import request from 'supertest';
import { API, createTestApp, createUserWithRole, login, resetDatabase, STRONG_PASSWORD, superAdmin, TestContext } from './helpers';
import { AuthService } from '../src/auth/auth.service';

describe('Authentication & sessions', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
  });
  afterAll(async () => ctx.app.close());

  it('rejects bad credentials with a generic message and audits the attempt', async () => {
    const res = await request(ctx.http).post(`${API}/auth/login`).send({ email: 'nobody@test.local', password: 'x' }).expect(401);
    expect(res.body.error.message).toBe('Invalid email or password.');
    const log = await ctx.prisma.auditLog.findFirst({ where: { action: 'auth.login_failed', actorEmail: 'nobody@test.local' } });
    expect(log?.success).toBe(false);
  });

  it('logs in, sets HTTP-only SameSite cookies and returns permissions', async () => {
    const res = await request(ctx.http).post(`${API}/auth/login`).send({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_INITIAL_PASSWORD }).expect(200);
    const cookies = ([] as string[]).concat(res.headers['set-cookie']);
    const sid = cookies.find((c) => c.startsWith('bitcnii_sid='))!;
    expect(sid).toMatch(/HttpOnly/i);
    expect(sid).toMatch(/SameSite=Strict/i);
    expect(sid).toMatch(/Path=\/api/);
    expect(res.body.data.permissions).toContain('users.manage');
    expect(res.body.data.isSuperAdmin).toBe(true);
    // Only a hash of the session token is stored
    const token = decodeURIComponent(sid.split(';')[0].split('=')[1]);
    expect(await ctx.prisma.session.count({ where: { tokenHash: token } })).toBe(0);
  });

  it('requires authentication for admin endpoints', async () => {
    await request(ctx.http).get(`${API}/admin/participants`).expect(401);
    await request(ctx.http).get(`${API}/admin/users`).expect(401);
  });

  it('enforces CSRF token on state-changing requests', async () => {
    const admin = await superAdmin(ctx);
    await request(ctx.http).post(`${API}/auth/logout`).set('Cookie', admin.cookie).expect(403);
    await request(ctx.http).post(`${API}/auth/logout`).set('Cookie', admin.cookie).set('X-CSRF-Token', 'wrong').expect(403);
  });

  it('rejects requests from foreign origins', async () => {
    const admin = await superAdmin(ctx);
    const res = await admin.post('/auth/logout').set('Origin', 'https://evil.example').expect(403);
    expect(res.body.error.code).toBe('ORIGIN_NOT_ALLOWED');
  });

  it('locks the account after repeated failures', async () => {
    await createUserWithRole(ctx.prisma, 'Viewer', 'lockme@test.local');
    for (let i = 0; i < 5; i++) {
      await request(ctx.http).post(`${API}/auth/login`).send({ email: 'lockme@test.local', password: 'wrong-password' }).expect(401);
    }
    const res = await request(ctx.http).post(`${API}/auth/login`).send({ email: 'lockme@test.local', password: STRONG_PASSWORD }).expect(401);
    expect(res.body.error.code).toBe('ACCOUNT_LOCKED');
    expect(await ctx.prisma.auditLog.count({ where: { action: 'auth.account_locked' } })).toBeGreaterThan(0);
  });

  it('expires sessions after the idle timeout', async () => {
    const viewer = await createUserWithRole(ctx.prisma, 'Viewer', 'idle@test.local');
    const agent = await login(ctx.http, viewer.email, STRONG_PASSWORD);
    await agent.get('/auth/me').expect(200);
    await ctx.prisma.session.updateMany({ where: { userId: viewer.id }, data: { lastSeenAt: new Date(Date.now() - 61 * 60_000) } });
    const res = await agent.get('/auth/me').expect(401);
    expect(res.body.error.code).toBe('SESSION_EXPIRED');
  });

  it('logout revokes the session', async () => {
    const admin = await superAdmin(ctx);
    await admin.post('/auth/logout').expect(200);
    await admin.get('/auth/me').expect(401);
  });

  it('forces a password change before other access, then allows it', async () => {
    const u = await createUserWithRole(ctx.prisma, 'Viewer', 'mustchange@test.local');
    await ctx.prisma.user.update({ where: { id: u.id }, data: { mustChangePassword: true } });
    const agent = await login(ctx.http, u.email, STRONG_PASSWORD);
    const blocked = await agent.get('/admin/dashboard').expect(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    await agent.post('/auth/password/change').send({ currentPassword: STRONG_PASSWORD, newPassword: 'weak' }).expect(400);
    await agent.post('/auth/password/change').send({ currentPassword: STRONG_PASSWORD, newPassword: 'N3w!Password#2026' }).expect(200);
    await agent.get('/admin/dashboard').expect(200);
  });

  it('password reset: generic response, single-use token, revokes sessions', async () => {
    const u = await createUserWithRole(ctx.prisma, 'Viewer', 'reset@test.local');
    const agent = await login(ctx.http, u.email, STRONG_PASSWORD);
    const forgot1 = await request(ctx.http).post(`${API}/auth/password/forgot`).send({ email: u.email }).expect(200);
    const forgot2 = await request(ctx.http).post(`${API}/auth/password/forgot`).send({ email: 'missing@test.local' }).expect(200);
    expect(forgot1.body).toEqual(forgot2.body); // no account enumeration

    const link = await ctx.app.get(AuthService).createResetLink(u.id, null);
    const token = new URL(link).searchParams.get('token')!;
    await request(ctx.http).post(`${API}/auth/password/reset`).send({ token, password: 'Reset!Passw0rd#1' }).expect(200);
    await request(ctx.http).post(`${API}/auth/password/reset`).send({ token, password: 'Reset!Passw0rd#2' }).expect(400);
    await agent.get('/auth/me').expect(401);
    await login(ctx.http, u.email, 'Reset!Passw0rd#1');
  });

  it('deactivated accounts cannot sign in and lose their sessions', async () => {
    const admin = await superAdmin(ctx);
    const u = await createUserWithRole(ctx.prisma, 'Viewer', 'deactivate@test.local');
    const agent = await login(ctx.http, u.email, STRONG_PASSWORD);
    await admin.patch(`/admin/users/${u.id}`).send({ isActive: false }).expect(200);
    await agent.get('/auth/me').expect(401);
    const res = await request(ctx.http).post(`${API}/auth/login`).send({ email: u.email, password: STRONG_PASSWORD }).expect(401);
    expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
  });
});
