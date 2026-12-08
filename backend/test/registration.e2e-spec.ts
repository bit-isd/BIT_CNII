import request from 'supertest';
import { MailService } from '../src/common/mail.service';
import { API, createTestApp, formOptions, FormOptions, participantBody, register, resetDatabase, superAdmin, TestContext } from './helpers';

describe('Public registration', () => {
  let ctx: TestContext;
  let opts: FormOptions;

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDatabase(ctx.prisma);
    opts = await formOptions(ctx.http);
  });
  afterAll(async () => ctx.app.close());

  it('serves the current event, agenda and form options', async () => {
    const res = await request(ctx.http).get(`${API}/public/events/current`).expect(200);
    expect(res.body.data.title).toContain('Critical National Information Infrastructure');
    expect(res.body.data.agenda).toHaveLength(17);
    expect(res.body.data.agenda[0]).toMatchObject({ startTime: '09:30', endTime: '10:00' });
    expect(res.body.data.registration.isOpen).toBe(true);
    expect(new Date(res.body.data.startsAt).toISOString()).toBe('2026-12-21T09:00:00.000Z');
    expect(opts.lgas.map((l) => l.label)).toEqual(expect.arrayContaining(['Abeokuta North', 'Sagamu', 'Not Applicable', 'State-wide']));
    expect(opts.lgas).toHaveLength(22);
    expect(opts.sectors).toHaveLength(8);
    expect(opts.titles.map((t) => t.label)).toEqual(['Mr.', 'Mrs.', 'Miss.', 'Dr.', 'Prof.', 'Engr.', 'Other']);
  });

  it('registers a participant and returns a formatted registration number and token', async () => {
    const res = await register(ctx.http, participantBody(opts, { firstName: 'Ọlátúndún', lastName: 'Adébáyọ̀' })).expect(201);
    expect(res.body.data.registrationNumber).toMatch(/^BITCNII26-\d{6}$/);
    expect(res.body.data.token).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(res.body.data.fullName).toBe('Ọlátúndún Adébáyọ̀');
    const row = await ctx.prisma.participant.findUniqueOrThrow({ where: { registrationNumber: res.body.data.registrationNumber } });
    expect(row.phone).toMatch(/^\+234/);
    expect(row.source).toBe('PUBLIC');
    expect(row.status).toBe('REGISTERED');
  });

  it('emails a confirmation with the badge link when an email is given and SMTP is configured', async () => {
    const mail = ctx.app.get(MailService);
    const enabled = jest.spyOn(mail, 'enabled', 'get').mockReturnValue(true);
    const send = jest.spyOn(mail, 'send').mockResolvedValue(true);
    try {
      const res = await register(ctx.http, participantBody(opts, { email: 'confirm.me@example.gov.ng' })).expect(201);
      await new Promise((r) => setImmediate(r));
      expect(send).toHaveBeenCalledTimes(1);
      const [to, subject, text] = send.mock.calls[0];
      expect(to).toBe('confirm.me@example.gov.ng');
      expect(subject).toContain(res.body.data.registrationNumber);
      expect(text).toContain(`/registration/confirmation/${res.body.data.token}`);
      expect(text).toContain('Monday, 21 December 2026');

      // No email address → no email; a failing mail server never fails the registration.
      send.mockClear();
      await register(ctx.http, participantBody(opts, { email: undefined })).expect(201);
      send.mockRejectedValueOnce(new Error('SMTP down'));
      await register(ctx.http, participantBody(opts)).expect(201);
      await new Promise((r) => setImmediate(r));
      expect(send).toHaveBeenCalledTimes(1);
    } finally {
      enabled.mockRestore();
      send.mockRestore();
    }
  });

  it('validates required fields and formats on the server', async () => {
    const res = await register(ctx.http, { firstName: '', phone: '12', email: 'not-an-email', privacyAccepted: false }).expect(400);
    expect(Object.keys(res.body.error.fields)).toEqual(
      expect.arrayContaining(['firstName', 'lastName', 'designation', 'phone', 'email', 'sectorId', 'lgaId', 'privacyAccepted']),
    );
  });

  it('requires detail when "Other" is chosen', async () => {
    const other = opts.sectors.find((s) => s.requiresDetail)!;
    const res = await register(ctx.http, participantBody(opts, { sectorId: other.id })).expect(400);
    expect(res.body.error.fields.sectorOther).toBeDefined();
    await register(ctx.http, participantBody(opts, { sectorId: other.id, sectorOther: 'Utility company' })).expect(201);
  });

  it('rejects ids that are not options of the right list', async () => {
    const res = await register(ctx.http, participantBody(opts, { sectorId: opts.lgas[0].id })).expect(400);
    expect(res.body.error.fields.sectorId).toBeDefined();
  });

  it('uses the selected organisation option label as the organisation name', async () => {
    const org = opts.organisations[0];
    const res = await register(ctx.http, participantBody(opts, { organisationId: org.id, organisationName: undefined })).expect(201);
    const row = await ctx.prisma.participant.findUniqueOrThrow({ where: { registrationNumber: res.body.data.registrationNumber } });
    expect(row.organisationName).toBe(org.label);
    expect(row.organisationId).toBe(org.id);
  });

  it('treats an immediate identical resubmission as the same registration', async () => {
    const body = participantBody(opts);
    const first = await register(ctx.http, body).expect(201);
    const second = await register(ctx.http, body).expect(201);
    expect(second.body.data.registrationNumber).toBe(first.body.data.registrationNumber);
    expect(second.body.data.replayed).toBe(true);
  });

  it('blocks duplicates by email and by phone without overwriting', async () => {
    const body = participantBody(opts);
    const first = await register(ctx.http, body).expect(201);
    const sameEmail = await register(ctx.http, participantBody(opts, { email: body.email, firstName: 'Someone' })).expect(409);
    expect(sameEmail.body.error.code).toBe('DUPLICATE_REGISTRATION');
    expect(sameEmail.body.error.fields.email).toBeDefined();
    expect(sameEmail.body.error.details).toBeUndefined(); // no internal ids leak publicly
    const samePhone = await register(ctx.http, participantBody(opts, { phone: body.phone, firstName: 'Other' })).expect(409);
    expect(samePhone.body.error.fields.phone).toBeDefined();
    const row = await ctx.prisma.participant.findUniqueOrThrow({ where: { registrationNumber: first.body.data.registrationNumber } });
    expect(row.firstName).toBe(body.firstName);
  });

  it('duplicate detection is configurable', async () => {
    const event = await ctx.prisma.event.findFirstOrThrow({ where: { isCurrent: true } });
    await ctx.prisma.registrationSettings.update({ where: { eventId: event.id }, data: { dedupeByPhone: false } });
    const body = participantBody(opts);
    await register(ctx.http, body).expect(201);
    await register(ctx.http, participantBody(opts, { phone: body.phone, email: undefined, firstName: 'Shared' })).expect(201);
    await ctx.prisma.registrationSettings.update({ where: { eventId: event.id }, data: { dedupeByPhone: true } });
  });

  it('generates unique, gap-free registration numbers under concurrent submissions', async () => {
    const before = await ctx.prisma.event.findFirstOrThrow({ where: { isCurrent: true } });
    const bodies = Array.from({ length: 30 }, () => participantBody(opts));
    const results = await Promise.all(bodies.map((b) => register(ctx.http, b)));
    expect(results.every((r) => r.status === 201)).toBe(true);
    const numbers = results.map((r) => r.body.data.registrationNumber as string);
    expect(new Set(numbers).size).toBe(30);
    const seqs = numbers.map((n) => Number(n.split('-')[1])).sort((a, b) => a - b);
    expect(seqs[0]).toBe(before.registrationSeq + 1);
    expect(seqs[29]).toBe(before.registrationSeq + 30);
  });

  it('enforces the duplicate constraint at the database level under concurrency', async () => {
    const body = participantBody(opts);
    const variants = Array.from({ length: 8 }, (_, i) => ({ ...body, firstName: `Racer${'abcdefgh'[i]}` }));
    const results = await Promise.all(variants.map((b) => register(ctx.http, b)));
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(7);
  });

  it('confirmation shows badge data only; verification reveals the minimum', async () => {
    const res = await register(ctx.http, participantBody(opts)).expect(201);
    const { token, registrationNumber } = res.body.data;
    const conf = await request(ctx.http).get(`${API}/public/registration/${token}`).expect(200);
    expect(conf.body.data).toMatchObject({ registrationNumber, title: 'Dr.' });
    expect(conf.body.data.event.venueName).toBe('Ogun TechHub Main Hall');
    expect(JSON.stringify(conf.body.data)).not.toMatch(/@example\.gov\.ng|\+234/);

    const ver = await request(ctx.http).get(`${API}/public/registration/verify/${token}`).expect(200);
    expect(ver.body.data).toMatchObject({ valid: true, registrationNumber });
    expect(Object.keys(ver.body.data).sort()).toEqual(['checkedIn', 'event', 'eventDate', 'name', 'registrationNumber', 'status', 'valid']);

    const bad = await request(ctx.http).get(`${API}/public/registration/verify/not-a-real-token-123456789`).expect(200);
    expect(bad.body.data.valid).toBe(false);
    await request(ctx.http).get(`${API}/public/registration/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`).expect(404);
  });

  it('lets a participant recover their badge with registration number + phone', async () => {
    const body = participantBody(opts);
    const res = await register(ctx.http, body).expect(201);
    const ok = await request(ctx.http).post(`${API}/public/registration/lookup`).send({ registrationNumber: res.body.data.registrationNumber.toLowerCase(), phone: body.phone }).expect(200);
    expect(ok.body.data.token).toBe(res.body.data.token);
    await request(ctx.http).post(`${API}/public/registration/lookup`).send({ registrationNumber: res.body.data.registrationNumber, phone: '08099999999' }).expect(404);
  });

  it('honours closed / scheduled registration but still allows admin manual registration', async () => {
    const admin = await superAdmin(ctx);
    await admin.patch('/admin/event-settings/registration').send({ registrationEnabled: false, closedMessage: 'Closed for now.' }).expect(200);
    const closed = await register(ctx.http, participantBody(opts)).expect(403);
    expect(closed.body.error).toMatchObject({ code: 'REGISTRATION_CLOSED', message: 'Closed for now.' });
    const ev = await request(ctx.http).get(`${API}/public/events/current`).expect(200);
    expect(ev.body.data.registration).toMatchObject({ isOpen: false, state: 'DISABLED' });

    const { privacyAccepted: _p, ...manual } = participantBody(opts);
    const created = await admin.post('/admin/participants').send(manual).expect(201);
    expect(created.body.data.source).toBe('ADMIN');

    const future = new Date(Date.now() + 86400_000).toISOString();
    await admin.patch('/admin/event-settings/registration').send({ registrationEnabled: true, opensAt: future }).expect(200);
    const notYet = await register(ctx.http, participantBody(opts)).expect(403);
    expect(notYet.body.error.message).toMatch(/opens on/);
    await admin.patch('/admin/event-settings/registration').send({ opensAt: null }).expect(200);
    await register(ctx.http, participantBody(opts)).expect(201);
  });

  it('records the public registration in the audit log', async () => {
    const res = await register(ctx.http, participantBody(opts)).expect(201);
    const p = await ctx.prisma.participant.findUniqueOrThrow({ where: { registrationNumber: res.body.data.registrationNumber } });
    expect(await ctx.prisma.auditLog.count({ where: { action: 'participant.registered', resourceId: p.id } })).toBe(1);
  });
});
