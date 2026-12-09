import request from 'supertest';
import { API, createTestApp, createUserWithRole, formOptions, FormOptions, loginAs, participantBody, register, resetDatabase, superAdmin, TestContext } from './helpers';

const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n');

describe('RBAC, user/role administration and event materials', () => {
  let ctx: TestContext;
  let opts: FormOptions;
  let participantId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
    opts = await formOptions(ctx.http);
    const res = await register(ctx.http, participantBody(opts)).expect(201);
    participantId = (await ctx.prisma.participant.findUniqueOrThrow({ where: { registrationNumber: res.body.data.registrationNumber } })).id;
  });
  afterAll(async () => ctx.app.close());

  /** [method, path, body] → expected status per role. Backend enforcement only — no UI involved. */
  const matrix: { name: string; call: (a: Awaited<ReturnType<typeof loginAs>>) => request.Test; allowed: string[] }[] = [
    { name: 'list participants', call: (a) => a.get('/admin/participants'), allowed: ['Event Administrator', 'Registration Officer', 'Data Analyst', 'Viewer'] },
    { name: 'view dashboard', call: (a) => a.get('/admin/dashboard'), allowed: ['Event Administrator', 'Registration Officer', 'Data Analyst', 'Content Manager', 'Viewer'] },
    { name: 'export', call: (a) => a.get('/admin/exports/participants?format=csv'), allowed: ['Event Administrator', 'Data Analyst'] },
    { name: 'manage users', call: (a) => a.get('/admin/users'), allowed: [] },
    { name: 'manage roles', call: (a) => a.get('/admin/permissions'), allowed: [] },
    { name: 'read audit log', call: (a) => a.get('/admin/audit-logs'), allowed: [] },
    { name: 'system settings', call: (a) => a.get('/admin/system-settings'), allowed: [] },
    { name: 'manage categories', call: (a) => a.get('/admin/categories'), allowed: ['Event Administrator'] },
    { name: 'manage materials', call: (a) => a.get('/admin/event-materials'), allowed: ['Event Administrator', 'Content Manager'] },
    { name: 'manage agenda', call: (a) => a.get('/admin/agenda'), allowed: ['Event Administrator', 'Content Manager'] },
    { name: 'check-in lookup', call: (a) => a.get('/admin/check-ins/recent'), allowed: ['Event Administrator', 'Registration Officer'] },
  ];
  const roles = ['Event Administrator', 'Registration Officer', 'Data Analyst', 'Content Manager', 'Viewer'];

  for (const role of roles) {
    it(`enforces the permission matrix for ${role}`, async () => {
      const agent = await loginAs(ctx, role);
      for (const m of matrix) {
        const res = await m.call(agent);
        const expected = m.allowed.includes(role) ? 200 : 403;
        if (res.status !== expected) throw new Error(`${role} → ${m.name}: expected ${expected}, got ${res.status}`);
      }
    });
  }

  it('Registration Officer: can register and edit, cannot delete, export or manage users', async () => {
    const officer = await loginAs(ctx, 'Registration Officer');
    const { privacyAccepted: _p, ...manual } = participantBody(opts);
    await officer.post('/admin/participants').send(manual).expect(201);
    await officer.patch(`/admin/participants/${participantId}`).send({ designation: 'Deputy Director' }).expect(200);
    await officer.delete(`/admin/participants/${participantId}`).expect(403);
    await officer.post('/admin/participants/bulk').send({ ids: [participantId], action: 'archive' }).expect(403);
    await officer.post('/admin/users').send({ email: 'x@test.local', fullName: 'X', roleIds: [] }).expect(403);
    await officer.patch('/admin/event-settings/registration').send({ registrationEnabled: false }).expect(403);
  });

  it('Data Analyst: read-only for participant records', async () => {
    const analyst = await loginAs(ctx, 'Data Analyst');
    await analyst.patch(`/admin/participants/${participantId}`).send({ designation: 'Hacked' }).expect(403);
    await analyst.post('/admin/check-ins').send({ participantId, method: 'MANUAL' }).expect(403);
  });

  it('Viewer: sees masked contact details and cannot change them', async () => {
    const viewer = await loginAs(ctx, 'Viewer');
    const res = await viewer.get(`/admin/participants/${participantId}`).expect(200);
    expect(res.body.data.email).toMatch(/\*\*\*/);
    expect(res.body.data.phone).toMatch(/\*\*\*\*/);
    expect(res.body.data.contactMasked).toBe(true);
    expect(res.body.data.badgeUrl).toBeNull();
  });

  it('Content Manager: can edit content and agenda but not core event or registration settings', async () => {
    const cm = await loginAs(ctx, 'Content Manager');
    const current = await cm.get('/admin/event-settings').expect(200);
    const content = current.body.data.event.content;
    content.about.heading = 'About This Meeting';
    await cm.put('/admin/event-settings/content').send(content).expect(200);
    const pub = await request(ctx.http).get(`${API}/public/events/current`).expect(200);
    expect(pub.body.data.content.about.heading).toBe('About This Meeting');

    const item = await cm.post('/admin/agenda').send({ startTime: '14:15', endTime: '14:30', title: 'Departure', responsible: 'All' }).expect(201);
    await cm.patch(`/admin/agenda/${item.body.data.id}`).send({ startTime: '14:30', endTime: '14:20', title: 'X', responsible: 'Y' }).expect(400);
    await cm.delete(`/admin/agenda/${item.body.data.id}`).expect(200);

    await cm.patch('/admin/event-settings').send({ title: 'Changed' }).expect(403);
    await cm.patch('/admin/event-settings/registration').send({ registrationEnabled: false }).expect(403);
  });

  describe('user & role administration', () => {
    it('creates users with a one-time setup link and forces a password change', async () => {
      const admin = await superAdmin(ctx);
      const roles = (await admin.get('/admin/roles').expect(200)).body.data;
      const viewerRole = roles.find((r: { name: string }) => r.name === 'Viewer');
      const res = await admin.post('/admin/users').send({ email: 'New.User@Test.local', fullName: 'New User', roleIds: [viewerRole.id] }).expect(201);
      expect(res.body.data.user.email).toBe('new.user@test.local');
      expect(res.body.data.setupLink).toMatch(/\/admin\/reset-password\?token=/);
      expect(res.body.data.user.mustChangePassword).toBe(true);
      await admin.post('/admin/users').send({ email: 'new.user@test.local', fullName: 'Dup', roleIds: [viewerRole.id] }).expect(409);
    });

    it('prevents privilege escalation', async () => {
      const admin = await superAdmin(ctx);
      const roles = (await admin.get('/admin/roles').expect(200)).body.data as { id: string; name: string }[];
      const id = (n: string) => roles.find((r) => r.name === n)!.id;

      // A delegated user manager (custom role) cannot grant roles beyond their own permissions.
      const mgrRole = await admin.post('/admin/roles').send({ name: 'User Manager', permissionKeys: ['users.read', 'users.manage', 'dashboard.view', 'analytics.view', 'participants.read'] }).expect(201);
      const mgr = await createUserWithRole(ctx.prisma, 'User Manager', 'usermgr@test.local');
      const agent = await (await import('./helpers')).login(ctx.http, mgr.email, 'Str0ng!Passw0rd#2026');
      await agent.post('/admin/users').send({ email: 'esc1@test.local', fullName: 'Esc One', roleIds: [id('Super Administrator')] }).expect(403);
      await agent.post('/admin/users').send({ email: 'esc2@test.local', fullName: 'Esc Two', roleIds: [id('Event Administrator')] }).expect(403);
      await agent.post('/admin/users').send({ email: 'ok@test.local', fullName: 'Allowed User', roleIds: [id('Viewer')] }).expect(201);
      // Cannot manage a more privileged account
      const superUser = await ctx.prisma.user.findUniqueOrThrow({ where: { email: process.env.ADMIN_EMAIL! } });
      await agent.patch(`/admin/users/${superUser.id}`).send({ isActive: false }).expect(403);
      await agent.post(`/admin/users/${superUser.id}/reset-password`).expect(403);
      // Cannot change own roles
      await agent.patch(`/admin/users/${mgr.id}`).send({ roleIds: [id('Viewer')] }).expect(400);
      // Role editing requires roles.manage
      await agent.patch(`/admin/roles/${mgrRole.body.data.id}`).send({ name: 'User Manager', permissionKeys: ['users.manage', 'audit.read'] }).expect(403);
    });

    it('keeps at least one active Super Administrator and protects the super role', async () => {
      const admin = await superAdmin(ctx);
      const me = await admin.get('/auth/me').expect(200);
      await admin.patch(`/admin/users/${me.body.data.id}`).send({ isActive: false }).expect(400);
      const roles = (await admin.get('/admin/roles').expect(200)).body.data as { id: string; name: string; isSuperAdmin: boolean }[];
      const superRole = roles.find((r) => r.isSuperAdmin)!;
      await admin.patch(`/admin/roles/${superRole.id}`).send({ name: superRole.name, permissionKeys: [] }).expect(403);
      await admin.delete(`/admin/roles/${superRole.id}`).expect(409);
    });

    it('role permission changes take effect immediately', async () => {
      const admin = await superAdmin(ctx);
      const roles = (await admin.get('/admin/roles').expect(200)).body.data as { id: string; name: string; permissionKeys: string[] }[];
      const viewer = roles.find((r) => r.name === 'Viewer')!;
      const agent = await loginAs(ctx, 'Viewer');
      await agent.get('/admin/exports/participants?format=csv').expect(403);
      await admin.patch(`/admin/roles/${viewer.id}`).send({ name: 'Viewer', permissionKeys: [...viewer.permissionKeys, 'exports.run'] }).expect(200);
      await agent.get('/admin/exports/participants?format=csv').expect(200);
      await admin.patch(`/admin/roles/${viewer.id}`).send({ name: 'Viewer', permissionKeys: viewer.permissionKeys }).expect(200);
      expect(await ctx.prisma.auditLog.count({ where: { action: 'role.updated' } })).toBeGreaterThanOrEqual(2);
    });
  });

  describe('event materials', () => {
    it('upload → publish → public download → unpublish → denied', async () => {
      const cm = await loginAs(ctx, 'Content Manager');
      const up = await cm.post('/admin/event-materials').field('title', 'Event Brochure').field('category', 'BROCHURE').attach('file', PDF, 'brochure.pdf').expect(201);
      const id = up.body.data.id;
      expect(up.body.data.isPublished).toBe(false);
      expect(up.body.data.storedFilename).toMatch(/^[0-9a-f-]{36}\.pdf$/);

      await request(ctx.http).get(`${API}/public/materials/${id}/download`).expect(404);
      expect((await request(ctx.http).get(`${API}/public/materials`).expect(200)).body.data).toHaveLength(0);

      await cm.patch(`/admin/event-materials/${id}`).send({ isPublished: true }).expect(200);
      const list = await request(ctx.http).get(`${API}/public/materials`).expect(200);
      expect(list.body.data).toHaveLength(1);
      expect(JSON.stringify(list.body.data)).not.toMatch(/storedFilename|uploads|\.\//);
      const dl = await request(ctx.http).get(`${API}/public/materials/${id}/download`).buffer(true).parse((res, cb) => {
        const parts: Buffer[] = [];
        res.on('data', (c: Buffer) => parts.push(c));
        res.on('end', () => cb(null, Buffer.concat(parts)));
      }).expect(200);
      expect(Buffer.compare(dl.body as Buffer, PDF)).toBe(0);
      expect(dl.headers['content-type']).toBe('application/pdf');
      expect(dl.headers['content-disposition']).toContain('brochure.pdf');
      expect(dl.headers['x-content-type-options']).toBe('nosniff');

      await cm.patch(`/admin/event-materials/${id}`).send({ isPublished: false }).expect(200);
      await request(ctx.http).get(`${API}/public/materials/${id}/download`).expect(404);
      // admins can still preview unpublished documents
      await cm.get(`/admin/event-materials/${id}/download`).expect(200);

      await cm.delete(`/admin/event-materials/${id}`).expect(200);
      await cm.get(`/admin/event-materials/${id}/download`).expect(404);
      const actions = (await ctx.prisma.auditLog.findMany({ where: { resourceId: id }, select: { action: true } })).map((a) => a.action);
      expect(actions).toEqual(expect.arrayContaining(['material.uploaded', 'material.published', 'material.unpublished', 'material.deleted']));
    });

    it('rejects disguised or disallowed files', async () => {
      const cm = await loginAs(ctx, 'Content Manager');
      const exe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00\xff\xff');
      const r1 = await cm.post('/admin/event-materials').field('title', 'Fake').attach('file', exe, 'report.pdf').expect(400);
      expect(r1.body.error.code).toBe('INVALID_FILE');
      await cm.post('/admin/event-materials').field('title', 'Script').attach('file', Buffer.from('<script>alert(1)</script>'), 'x.html').expect(400);
      await cm.post('/admin/event-materials').field('title', 'No file').expect(400);
      const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(6 * 1024 * 1024)]);
      await cm.post('/admin/event-materials').field('title', 'Huge').attach('file', big, 'big.pdf').expect(413);
    });

    it('viewers cannot upload', async () => {
      const viewer = await loginAs(ctx, 'Viewer');
      await viewer.post('/admin/event-materials').field('title', 'Nope').attach('file', PDF, 'x.pdf').expect(403);
    });
  });
});
