import request from 'supertest';
import { API, createTestApp, formOptions, FormOptions, loginAs, participantBody, register, resetDatabase, superAdmin, TestContext } from './helpers';

describe('Admin: participants, check-in, categories, analytics, exports, audit', () => {
  let ctx: TestContext;
  let opts: FormOptions;
  const regs: { registrationNumber: string; token: string; id: string; body: ReturnType<typeof participantBody> }[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
    opts = await formOptions(ctx.http);
    const sector2 = opts.sectors[1].id;
    const lga2 = opts.lgas[5].id;
    for (let i = 0; i < 12; i++) {
      const body = participantBody(opts, i % 3 === 0 ? { sectorId: sector2, lgaId: lga2, organisationName: 'Ogun TechHub' } : {});
      const res = await register(ctx.http, body).expect(201);
      const row = await ctx.prisma.participant.findUniqueOrThrow({ where: { registrationNumber: res.body.data.registrationNumber } });
      regs.push({ ...res.body.data, id: row.id, body });
    }
  });
  afterAll(async () => ctx.app.close());

  describe('participants', () => {
    it('lists with server-side pagination, sorting and filtering', async () => {
      const admin = await superAdmin(ctx);
      const page = await admin.get('/admin/participants?page=2&pageSize=5&sort=registrationNumber&order=asc').expect(200);
      expect(page.body.meta).toMatchObject({ page: 2, pageSize: 5, total: 12, totalPages: 3 });
      expect(page.body.data[0].registrationNumber).toBe(regs[5].registrationNumber);

      const bySector = await admin.get(`/admin/participants?sectorIds=${opts.sectors[1].id}`).expect(200);
      expect(bySector.body.meta.total).toBe(4);
      const byOrg = await admin.get('/admin/participants?organisation=techhub').expect(200);
      expect(byOrg.body.meta.total).toBe(4);
      const byLgaAndSector = await admin.get(`/admin/participants?sectorIds=${opts.sectors[1].id}&lgaIds=${opts.lgas[0].id}`).expect(200);
      expect(byLgaAndSector.body.meta.total).toBe(0);

      const search = await admin.get(`/admin/participants?q=${encodeURIComponent(regs[3].registrationNumber)}`).expect(200);
      expect(search.body.data).toHaveLength(1);
      const phoneSearch = await admin.get(`/admin/participants?q=${encodeURIComponent(regs[4].body.phone as string)}`).expect(200);
      expect(phoneSearch.body.data[0].registrationNumber).toBe(regs[4].registrationNumber);

      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
      const dated = await admin.get(`/admin/participants?from=${today}&to=${today}`).expect(200);
      expect(dated.body.meta.total).toBe(12);
      const past = await admin.get('/admin/participants?from=2020-01-01&to=2020-01-31').expect(200);
      expect(past.body.meta.total).toBe(0);
    });

    it('returns details and edits with audit trail and modifier tracking', async () => {
      const admin = await superAdmin(ctx);
      const target = regs[0];
      const detail = await admin.get(`/admin/participants/${target.id}`).expect(200);
      expect(detail.body.data.badgeUrl).toContain(target.token);
      const upd = await admin.patch(`/admin/participants/${target.id}`).send({ designation: 'Permanent Secretary', adminNotes: 'VIP' }).expect(200);
      expect(upd.body.data.designation).toBe('Permanent Secretary');
      expect(upd.body.data.updatedBy.fullName).toBeDefined();
      const log = await ctx.prisma.auditLog.findFirst({ where: { action: 'participant.updated', resourceId: target.id } });
      expect(log?.metadata).toMatchObject({ fields: expect.arrayContaining(['designation', 'adminNotes']) });
    });

    it('prevents edits that collide with another registration', async () => {
      const admin = await superAdmin(ctx);
      const res = await admin.patch(`/admin/participants/${regs[1].id}`).send({ email: regs[2].body.email }).expect(409);
      expect(res.body.error.code).toBe('DUPLICATE_REGISTRATION');
    });

    it('archives and restores (soft delete)', async () => {
      const admin = await superAdmin(ctx);
      await admin.delete(`/admin/participants/${regs[11].id}`).send({ reason: 'test' }).expect(200);
      expect((await admin.get('/admin/participants').expect(200)).body.meta.total).toBe(11);
      expect((await admin.get('/admin/participants?archived=only').expect(200)).body.meta.total).toBe(1);
      const row = await ctx.prisma.participant.findUniqueOrThrow({ where: { id: regs[11].id } });
      expect(row.deletedAt).not.toBeNull();
      await admin.post(`/admin/participants/${regs[11].id}/restore`).expect(200);
      expect((await admin.get('/admin/participants').expect(200)).body.meta.total).toBe(12);
    });

    it('resolves duplicates by marking and linking records', async () => {
      const admin = await superAdmin(ctx);
      const { privacyAccepted: _p, ...manual } = participantBody(opts, { email: regs[6].body.email });
      const conflict = await admin.post('/admin/participants').send(manual).expect(409);
      expect(conflict.body.error.details.duplicateId).toBe(regs[6].id);
      const forced = await admin.post('/admin/participants').send({ ...manual, allowDuplicate: true }).expect(201);
      const marked = await admin.post(`/admin/participants/${forced.body.data.id}/mark-duplicate`).send({ duplicateOfId: regs[6].id }).expect(200);
      expect(marked.body.data).toMatchObject({ status: 'DUPLICATE', duplicateOfId: regs[6].id });
      await admin.delete(`/admin/participants/${forced.body.data.id}`).expect(200);
    });

    it('runs bulk actions with per-action permission checks', async () => {
      const admin = await superAdmin(ctx);
      const ids = [regs[9].id, regs[10].id];
      const res = await admin.post('/admin/participants/bulk').send({ ids, action: 'set_status', status: 'CANCELLED' }).expect(200);
      expect(res.body.data.succeeded).toBe(2);
      await admin.post('/admin/participants/bulk').send({ ids, action: 'set_status', status: 'REGISTERED' }).expect(200);
      expect(await ctx.prisma.auditLog.count({ where: { action: 'participant.bulk_action' } })).toBe(2);
    });
  });

  describe('check-in', () => {
    it('checks in by QR URL, blocks duplicates, allows override and undo', async () => {
      const officer = await loginAs(ctx, 'Registration Officer');
      const target = regs[2];
      const preview = await officer.get(`/admin/check-ins/lookup?code=${encodeURIComponent(`https://x/verify/${target.token}`)}`).expect(200);
      expect(preview.body.data).toMatchObject({ registrationNumber: target.registrationNumber, checkedIn: false });

      const ok = await officer.post('/admin/check-ins').send({ code: `https://x/verify/${target.token}`, method: 'QR' }).expect(200);
      expect(ok.body.data.action).toBe('CHECK_IN');
      expect(ok.body.data.participant.checkedIn).toBe(true);

      const again = await officer.post('/admin/check-ins').send({ code: target.registrationNumber, method: 'MANUAL' }).expect(409);
      expect(again.body.error.code).toBe('ALREADY_CHECKED_IN');
      expect(again.body.error.details.canOverride).toBe(false);
      await officer.post('/admin/check-ins').send({ code: target.registrationNumber, method: 'MANUAL', override: true }).expect(403);
      await officer.post(`/admin/check-ins/${target.id}/undo`).send({}).expect(403);

      const admin = await superAdmin(ctx);
      const over = await admin.post('/admin/check-ins').send({ participantId: target.id, method: 'MANUAL', override: true }).expect(200);
      expect(over.body.data.action).toBe('OVERRIDE_CHECK_IN');
      await admin.post(`/admin/check-ins/${target.id}/undo`).send({ note: 'mistake' }).expect(200);
      const history = await ctx.prisma.checkIn.findMany({ where: { participantId: target.id }, orderBy: { createdAt: 'asc' } });
      expect(history.map((h) => h.action)).toEqual(['CHECK_IN', 'OVERRIDE_CHECK_IN', 'UNDO']);
      const verify = await request(ctx.http).get(`${API}/public/registration/verify/${target.token}`).expect(200);
      expect(verify.body.data.checkedIn).toBe(false);
    });

    it('only one of two simultaneous scans succeeds', async () => {
      const officer = await loginAs(ctx, 'Registration Officer');
      const t = regs[3];
      const [a, b] = await Promise.all([
        officer.post('/admin/check-ins').send({ code: t.token, method: 'QR' }),
        officer.post('/admin/check-ins').send({ code: t.token, method: 'QR' }),
      ]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      expect(await ctx.prisma.checkIn.count({ where: { participantId: t.id } })).toBe(1);
    });

    it('refuses cancelled registrations without override', async () => {
      const admin = await superAdmin(ctx);
      const t = regs[8];
      await admin.patch(`/admin/participants/${t.id}`).send({ status: 'CANCELLED' }).expect(200);
      const officer = await loginAs(ctx, 'Registration Officer');
      const res = await officer.post('/admin/check-ins').send({ participantId: t.id, method: 'MANUAL' }).expect(409);
      expect(res.body.error.code).toBe('NOT_ELIGIBLE');
      await admin.patch(`/admin/participants/${t.id}`).send({ status: 'REGISTERED' }).expect(200);
    });
  });

  describe('dynamic categories', () => {
    it('new options appear on the public form immediately; deactivated ones disappear and are rejected', async () => {
      const admin = await loginAs(ctx, 'Event Administrator');
      const cats = await admin.get('/admin/categories').expect(200);
      const sectorCat = cats.body.data.find((c: { code: string }) => c.code === 'SECTOR');
      const created = await admin.post(`/admin/categories/${sectorCat.id}/options`).send({ label: 'Power & Utilities' }).expect(201);
      await admin.post(`/admin/categories/${sectorCat.id}/options`).send({ label: 'power & utilities' }).expect(409);

      let pub = await formOptions(ctx.http);
      expect(pub.sectors.map((s) => s.label)).toContain('Power & Utilities');
      const reg = await register(ctx.http, participantBody(pub, { sectorId: created.body.data.id })).expect(201);

      await admin.patch(`/admin/categories/options/${created.body.data.id}`).send({ isActive: false }).expect(200);
      pub = await formOptions(ctx.http);
      expect(pub.sectors.map((s) => s.label)).not.toContain('Power & Utilities');
      await register(ctx.http, participantBody(pub, { sectorId: created.body.data.id })).expect(400);

      // Used options cannot be hard-deleted; history is preserved
      const del = await admin.delete(`/admin/categories/options/${created.body.data.id}`).expect(409);
      expect(del.body.error.code).toBe('IN_USE');
      const p = await ctx.prisma.participant.findUniqueOrThrow({ where: { registrationNumber: reg.body.data.registrationNumber }, include: { sector: true } });
      expect(p.sector.label).toBe('Power & Utilities');

      // Usage counts
      const list = await admin.get(`/admin/categories/${sectorCat.id}/options`).expect(200);
      expect(list.body.data.options.find((o: { id: string }) => o.id === created.body.data.id).usageCount).toBe(1);

      // Unused options can be deleted; system lists cannot
      const unused = await admin.post(`/admin/categories/${sectorCat.id}/options`).send({ label: 'Temporary' }).expect(201);
      await admin.delete(`/admin/categories/options/${unused.body.data.id}`).expect(200);
      await admin.delete(`/admin/categories/${sectorCat.id}`).expect(409);
    });

    it('reorders options', async () => {
      const admin = await superAdmin(ctx);
      const cats = await admin.get('/admin/categories').expect(200);
      const titleCat = cats.body.data.find((c: { code: string }) => c.code === 'TITLE');
      const list = await admin.get(`/admin/categories/${titleCat.id}/options`).expect(200);
      const ids = list.body.data.options.map((o: { id: string }) => o.id).reverse();
      await admin.post(`/admin/categories/${titleCat.id}/options/reorder`).send({ ids }).expect(200);
      const pub = await formOptions(ctx.http);
      expect(pub.titles[0].label).toBe('Other');
      await admin.post(`/admin/categories/${titleCat.id}/options/reorder`).send({ ids: [...ids].reverse() }).expect(200);
    });
  });

  describe('dashboard & analytics', () => {
    it('reports KPIs computed from the database', async () => {
      const admin = await superAdmin(ctx);
      const total = await ctx.prisma.participant.count({ where: { deletedAt: null, status: 'REGISTERED' } });
      const checked = await ctx.prisma.participant.count({ where: { deletedAt: null, status: 'REGISTERED', checkedIn: true } });
      const res = await admin.get('/admin/dashboard').expect(200);
      expect(res.body.data.kpis).toMatchObject({ totalRegistered: total, registrationsToday: total, checkedIn: checked, pendingCheckIns: total - checked });
      expect(res.body.data.kpis.activeAdminUsers).toBeGreaterThan(0);

      const a = await admin.get('/admin/analytics').expect(200);
      expect(a.body.data.trend.at(-1).cumulative).toBe(total);
      expect(a.body.data.bySector.reduce((s: number, x: { count: number }) => s + x.count, 0)).toBe(total);
      expect(a.body.data.byOrganisation.find((o: { label: string }) => o.label === 'Ogun TechHub').count).toBe(4);
      await admin.get('/admin/analytics?from=2026-12-10&to=2026-12-01').expect(400);
    });
  });

  describe('exports', () => {
    it('exports the full filtered dataset as CSV, XLSX and PDF and audits it', async () => {
      const analyst = await loginAs(ctx, 'Data Analyst');
      const csv = await analyst.get(`/admin/exports/participants?format=csv&sectorIds=${opts.sectors[1].id}`).expect(200);
      expect(csv.headers['content-type']).toMatch(/text\/csv/);
      expect(csv.headers['content-disposition']).toMatch(/attachment; filename="BITCNII26-participants-/);
      const lines = csv.text.trim().split('\r\n');
      expect(lines[0].replace('﻿', '')).toMatch(/^Reg\. Number,Title,Full Name/);
      expect(lines).toHaveLength(1 + 4);

      const all = await analyst.get('/admin/exports/participants?format=csv&pageSize=5').expect(200);
      const totalActive = await ctx.prisma.participant.count({ where: { deletedAt: null } });
      expect(all.text.trim().split('\r\n')).toHaveLength(1 + totalActive); // not limited to a page

      const selected = await analyst.post('/admin/exports/participants').send({ format: 'csv', ids: [regs[0].id, regs[1].id] }).expect(200);
      expect(selected.text.trim().split('\r\n')).toHaveLength(3);

      const xlsx = await analyst.get('/admin/exports/participants?format=xlsx').buffer(true).parse(binary as never).expect(200);
      expect((xlsx.body as Buffer).subarray(0, 2).toString()).toBe('PK');
      const pdf = await analyst.get('/admin/exports/participants?format=pdf&report=checkins').buffer(true).parse(binary as never).expect(200);
      expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

      expect(await ctx.prisma.auditLog.count({ where: { action: 'export.generated' } })).toBeGreaterThanOrEqual(5);
    });

    it('neutralises spreadsheet formulas in participant data', async () => {
      const admin = await superAdmin(ctx);
      await admin.patch(`/admin/participants/${regs[5].id}`).send({ designation: '=cmd|calc' }).expect(200);
      const csv = await admin.get(`/admin/exports/participants?format=csv&ids=${regs[5].id}`).expect(200);
      expect(csv.text).toContain(`'=cmd|calc`);
    });
  });

  describe('audit log', () => {
    it('is readable by auditors and immutable at the database level', async () => {
      const admin = await superAdmin(ctx);
      const res = await admin.get('/admin/audit-logs?action=participant.&pageSize=5').expect(200);
      expect(res.body.meta.total).toBeGreaterThan(0);
      expect(res.body.data[0].action).toMatch(/^participant\./);
      await expect(ctx.prisma.$executeRawUnsafe(`UPDATE audit_logs SET action = 'tampered'`)).rejects.toThrow(/append-only/);
      await expect(ctx.prisma.$executeRawUnsafe(`DELETE FROM audit_logs`)).rejects.toThrow(/append-only/);
    });
  });
});

function binary(res: NodeJS.ReadableStream & { setEncoding: (e: string) => void }, cb: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (c: Buffer) => chunks.push(Buffer.from(c)));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
}
