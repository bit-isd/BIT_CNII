import { computeCountdown } from './Countdown';
import { looksLikePhone, registrationSchema, toPayload } from './schema';
import { dataUrlToBlob } from './badge-export';

const valid = {
  firstName: 'Adébáyọ̀', lastName: "O'Neil-Ògún", designation: 'Director, ICT', phone: '0803 123 4567',
  sectorId: 's1', lgaId: 'l1', organisationId: 'o1', privacyAccepted: true,
};

describe('registration form validation', () => {
  it('accepts a complete registration, including Yoruba diacritics and apostrophes', () => {
    expect(registrationSchema.safeParse(valid).success).toBe(true);
  });

  it('reports every missing required field', () => {
    const r = registrationSchema.safeParse({ privacyAccepted: false, firstName: '', lastName: '', designation: '', phone: '', sectorId: '', lgaId: '' });
    expect(r.success).toBe(false);
    const paths = r.error!.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(['firstName', 'lastName', 'designation', 'phone', 'sectorId', 'lgaId', 'privacyAccepted', 'organisationName']));
  });

  it('requires an organisation name when the organisation is not in the list', () => {
    const r = registrationSchema.safeParse({ ...valid, organisationId: '', organisationName: '' });
    expect(r.success).toBe(false);
    expect(registrationSchema.safeParse({ ...valid, organisationId: '', organisationName: 'Ijebu-Ode Community Radio' }).success).toBe(true);
  });

  it('rejects names with digits or symbols and invalid emails', () => {
    expect(registrationSchema.safeParse({ ...valid, firstName: 'J0hn' }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...valid, lastName: '<script>' }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false);
    expect(registrationSchema.safeParse({ ...valid, email: '' }).success).toBe(true);
  });

  it.each([
    ['0803 123 4567', true], ['+234 803 123 4567', true], ['2348031234567', true], ['+44 20 7946 0958', true], ['803-123-4567', true],
    ['12345', false], ['080312345', false], ['phone', false],
  ])('phone %s → %s', (v, ok) => expect(looksLikePhone(v)).toBe(ok));

  it('builds an API payload without empty strings, preferring the listed organisation', () => {
    const p = toPayload({ ...valid, middleName: '', email: '', organisationName: 'typed', firstName: '  Ada ' } as never);
    expect(p).not.toHaveProperty('middleName');
    expect(p).not.toHaveProperty('email');
    expect(p).not.toHaveProperty('organisationName');
    expect(p.firstName).toBe('Ada');
  });
});

describe('countdown', () => {
  const start = new Date('2026-12-21T10:00:00+01:00');
  const end = new Date('2026-12-21T14:15:00+01:00');

  it('counts days, hours, minutes and seconds before the event', () => {
    const c = computeCountdown(new Date('2026-12-08T09:59:30+01:00'), start, end);
    expect(c.phase).toBe('before');
    expect([c.days, c.hours, c.minutes, c.seconds]).toEqual([13, 0, 0, 30]);
  });

  it('switches to "today" on the event day, "live" during and "ended" afterwards', () => {
    expect(computeCountdown(new Date('2026-12-21T08:00:00+01:00'), start, end).phase).toBe('today');
    expect(computeCountdown(new Date('2026-12-21T11:00:00+01:00'), start, end).phase).toBe('live');
    expect(computeCountdown(new Date('2026-12-21T15:00:00+01:00'), start, end).phase).toBe('ended');
  });
});

describe('dataUrlToBlob', () => {
  it('decodes a base64 data URL without using fetch (blocked by the production CSP)', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const blob = dataUrlToBlob('data:image/png;base64,iVBORw0KGgo=');
    expect(blob.type).toBe('image/png');
    const buf = await new Promise<ArrayBuffer>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result as ArrayBuffer);
      r.readAsArrayBuffer(blob);
    });
    expect(Array.from(new Uint8Array(buf))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
