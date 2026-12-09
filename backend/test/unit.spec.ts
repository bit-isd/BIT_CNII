import { normalisePhone, maskEmail, maskPhone, cleanText, formatRegistrationNumber } from '../src/common/util';
import { validateUpload } from '../src/event-materials/file-validation';
import { safeCell, toCsv } from '../src/exports/exports.service';
import { parseCode } from '../src/check-ins/check-ins.service';
import { isStrongPassword } from '../src/common/password';
import { lagosToday, lagosWeekStart } from '../src/analytics/analytics.service';
import { PublicRegistrationSchema } from '../src/registration/registration.schemas';
import { loadEnv } from '../src/common/env';
import { clientIpFromHeaders, clientIpMiddleware } from '../src/common/client-ip';
import { createFileStore, DiskStore } from '../src/event-materials/file-store';

describe('normalisePhone', () => {
  it.each([
    ['08031234567', '+2348031234567'],
    ['0803 123 4567', '+2348031234567'],
    ['+234 803 123 4567', '+2348031234567'],
    ['2348031234567', '+2348031234567'],
    ['8031234567', '+2348031234567'],
    ['00447911123456', '+447911123456'],
    ['+1 (202) 555-0143', '+12025550143'],
  ])('%s -> %s', (raw, expected) => expect(normalisePhone(raw)).toBe(expected));

  it.each(['123', 'abc', '080312', '+234 0803 123 4567 999', ''])('rejects %p', (raw) => expect(normalisePhone(raw)).toBeNull());
});

describe('text helpers', () => {
  it('cleans control characters and angle brackets', () => expect(cleanText('  <b>Hi</b>\u0000  there ')).toBe('bHi/b there'));
  it('masks contact details', () => {
    expect(maskEmail('john.doe@ogunstate.gov.ng')).toBe('j***@o***.gov.ng');
    expect(maskPhone('+2348031234567')).toBe('+234803****67');
  });
  it('formats registration numbers', () => expect(formatRegistrationNumber('BITCNII26', 42)).toBe('BITCNII26-000042'));
});

describe('password policy', () => {
  it('requires length and character classes', () => {
    expect(isStrongPassword('short1!A')).toBe(false);
    expect(isStrongPassword('alllowercase123!')).toBe(false);
    expect(isStrongPassword('Str0ng!Passw0rd#')).toBe(true);
  });
});

describe('validateUpload', () => {
  const all = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'];
  it('accepts a real PDF', () => expect(validateUpload('a.pdf', Buffer.from('%PDF-1.7\n...'), all)).toMatchObject({ ok: true, extension: 'pdf' }));
  it('rejects an executable renamed to .pdf', () => expect(validateUpload('a.pdf', Buffer.from('MZ\x90\x00\x03\x00\x00\x00rest'), all).ok).toBe(false));
  it('rejects disallowed extensions', () => expect(validateUpload('a.exe', Buffer.from('MZ\x90\x00\x03\x00\x00\x00'), all).ok).toBe(false));
  it('rejects html', () => expect(validateUpload('a.html', Buffer.from('<html></html>'), all).ok).toBe(false));
  it('accepts OOXML with the right directory', () => {
    const buf = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....[Content_Types].xml....word/document.xml')]);
    expect(validateUpload('a.docx', buf, all).ok).toBe(true);
    expect(validateUpload('a.xlsx', buf, all).ok).toBe(false);
  });
  it('rejects macro-enabled OOXML', () => {
    const buf = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('[Content_Types].xml word/vbaProject.bin')]);
    expect(validateUpload('a.docx', buf, all).ok).toBe(false);
  });
  it('respects the configured allow-list', () => expect(validateUpload('a.pdf', Buffer.from('%PDF-1.7'), ['docx']).ok).toBe(false));
});

describe('CSV export safety', () => {
  it('neutralises formula injection', () => {
    expect(safeCell('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(safeCell('+234803')).toBe(`'+234803`);
    expect(safeCell('Normal')).toBe('Normal');
  });
  it('quotes commas, quotes and newlines and adds a BOM', () => {
    const csv = toCsv(['a', 'b'], [['x,y', 'he said "hi"']]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('"x,y","he said ""hi"""');
  });
});

describe('check-in code parsing', () => {
  const token = 'abcdefghijklmnopqrstuvwxyz012345';
  it('extracts a token from a verification URL', () => expect(parseCode(`https://x.gov.ng/verify/${token}`)).toEqual({ token }));
  it('accepts a bare token', () => expect(parseCode(token)).toEqual({ token }));
  it('accepts a registration number (case-insensitive)', () => expect(parseCode('bitcnii26-000123')).toEqual({ registrationNumber: 'BITCNII26-000123' }));
  it('rejects garbage', () => expect(parseCode('hello world')).toEqual({}));
});

describe('Lagos calendar helpers', () => {
  it('uses Africa/Lagos for "today"', () => {
    // 23:30 UTC on 20 Dec is 00:30 on 21 Dec in Lagos
    expect(lagosToday(new Date('2026-12-20T23:30:00Z'))).toBe('2026-12-21');
  });
  it('finds Monday of the week', () => expect(lagosWeekStart(new Date('2026-12-24T12:00:00Z'))).toBe('2026-12-21'));
});

describe('public registration schema', () => {
  const base = {
    firstName: 'Ṣẹgun', lastName: "O'Brien-Adébáyọ̀", designation: 'Director', phone: '0803 123 4567',
    sectorId: '3f1b4d2a-1c2d-4e5f-8a9b-0c1d2e3f4a5b', lgaId: '3f1b4d2a-1c2d-4e5f-8a9b-0c1d2e3f4a5c',
    organisationName: 'BIT', privacyAccepted: true,
  };
  it('accepts Yoruba diacritics and normalises phone/email', () => {
    const r = PublicRegistrationSchema.parse({ ...base, email: ' Some.One@Example.GOV.ng ' });
    expect(r.phone).toBe('+2348031234567');
    expect(r.email).toBe('some.one@example.gov.ng');
    expect(r.firstName).toBe('Ṣẹgun');
  });
  it('requires an organisation', () => {
    const r = PublicRegistrationSchema.safeParse({ ...base, organisationName: undefined });
    expect(r.success).toBe(false);
  });
  it('rejects script injection in names', () => expect(PublicRegistrationSchema.safeParse({ ...base, firstName: '<script>alert(1)</script>' }).success).toBe(false));
  it('rejects a filled honeypot', () => expect(PublicRegistrationSchema.safeParse({ ...base, website: 'spam' }).success).toBe(false));
  it('strips unknown fields (mass assignment)', () => {
    const r = PublicRegistrationSchema.parse({ ...base, status: 'CANCELLED', checkedIn: true, registrationNumber: 'X' }) as Record<string, unknown>;
    expect(r.status).toBeUndefined();
    expect(r.checkedIn).toBeUndefined();
    expect(r.registrationNumber).toBeUndefined();
  });
});

describe('environment configuration', () => {
  const base = {
    NODE_ENV: 'production' as const,
    DBASE_HOST: 'db',
    DBASE_USER: 'bit_cnii',
    DBASE_PASSWORD: 'p@ss word',
    DBASE_NAME: 'bit_cnii',
    SESSION_SECRET: 'Zq8vN3kLw7Rt2Yb6Hm1Pc5Xf9Gj4Ds0Ua8Ke3Wn7Qo2',
    FRONTEND_URL: 'https://cnii.example.org',
  };

  it('treats blank optional values (as docker compose passes them) as unset', () => {
    const e = loadEnv({ ...base, PUBLIC_APP_URL: '', SMTP_PORT: '', SMTP_HOST: '', CORS_ORIGINS: '', DATABASE_URL: '', DBASE_PORT: '', DBASE_SSLMODE: '' });
    expect(e.PUBLIC_APP_URL).toBe('https://cnii.example.org');
    expect(e.SMTP_PORT).toBeUndefined();
    expect(e.corsOrigins).toEqual(['https://cnii.example.org']);
    expect(e.DATABASE_URL).toBe('postgresql://bit_cnii:p%40ss%20word@db:5432/bit_cnii?schema=public');
  });

  it.each([
    [undefined, 0], ['false', 0], ['true', 1], ['1', 1], ['2', 2],
  ])('reads TRUST_PROXY=%p as %p proxy hops', (v, hops) => {
    expect(loadEnv({ ...base, TRUST_PROXY: v }).TRUST_PROXY).toBe(hops);
  });

  it('rejects an unreadable TRUST_PROXY', () => {
    expect(() => loadEnv({ ...base, TRUST_PROXY: 'vercel' })).toThrow(/TRUST_PROXY/);
  });

  it('accepts a random production session secret but rejects placeholders', () => {
    expect(() => loadEnv({ ...base, SESSION_SECRET: 'xDEVq8vN3kLw7Rt2Yb6Hm1Pc5Xf9Gj4Ds0Ua8Ke3Wn' })).not.toThrow();
    expect(() => loadEnv({ ...base, SESSION_SECRET: 'CHANGE ME to a long random value please....' })).toThrow(/example value/);
  });

  it('stores materials on disk unless MATERIALS_BUCKET is set', () => {
    expect(createFileStore(loadEnv(base)).kind).toBe('disk');
    const s3 = { ...base, MATERIALS_BUCKET: 'event-materials', AWS_ENDPOINT_URL_S3: 'https://s3.example.org', AWS_ACCESS_KEY_ID: 'id', AWS_SECRET_ACCESS_KEY: 'secret' };
    expect(createFileStore(loadEnv(s3)).kind).toBe('s3');
  });

  it('refuses a bucket without its credentials', () => {
    expect(() => loadEnv({ ...base, MATERIALS_BUCKET: 'event-materials' })).toThrow(/AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY/);
  });

  it('still rejects values that are set but invalid', () => {
    expect(() => loadEnv({ ...base, PUBLIC_APP_URL: 'not a url' })).toThrow(/PUBLIC_APP_URL/);
  });
});

describe('DiskStore', () => {
  it('only accepts server-generated file names', async () => {
    const store = new DiskStore('./test-uploads');
    await expect(store.open('../../etc/passwd')).rejects.toThrow(/missing from storage/);
    await expect(store.open('00000000-0000-0000-0000-000000000000.pdf')).rejects.toThrow(/missing from storage/);
  });
});

describe('client IP from platform headers', () => {
  const H = ['x-vercel-forwarded-for', 'cf-connecting-ip'];

  it('takes the first listed header that holds a valid address', () => {
    expect(clientIpFromHeaders({ headers: { 'x-vercel-forwarded-for': '102.88.114.77', 'cf-connecting-ip': '18.134.248.160' } }, H)).toBe('102.88.114.77');
    expect(clientIpFromHeaders({ headers: { 'cf-connecting-ip': '102.88.114.77' } }, H)).toBe('102.88.114.77');
    expect(clientIpFromHeaders({ headers: { 'x-vercel-forwarded-for': '2001:db8::1, 10.0.0.1' } }, H)).toBe('2001:db8::1');
  });

  it('ignores junk and falls back to the normal address when no header applies', () => {
    expect(clientIpFromHeaders({ headers: { 'x-vercel-forwarded-for': 'not-an-ip', 'cf-connecting-ip': '' } }, H)).toBeUndefined();
    const req = { headers: {} } as never as import('express').Request;
    Object.defineProperty(req, 'ip', { get: () => '127.0.0.1', configurable: true });
    clientIpMiddleware(H)(req, {} as never, () => undefined);
    expect(req.ip).toBe('127.0.0.1');
  });

  it('overrides req.ip when a header applies', () => {
    const req = { headers: { 'x-vercel-forwarded-for': '102.88.114.77' } } as never as import('express').Request;
    clientIpMiddleware(H)(req, {} as never, () => undefined);
    expect(req.ip).toBe('102.88.114.77');
  });

  it('parses CLIENT_IP_HEADERS from the environment', () => {
    const base = { NODE_ENV: 'test' as const, DATABASE_URL: 'postgresql://u:p@h/test', SESSION_SECRET: 'Zq8vN3kLw7Rt2Yb6Hm1Pc5Xf9Gj4Ds0Ua8Ke3Wn7Qo2' };
    expect(loadEnv(base).CLIENT_IP_HEADERS).toEqual([]);
    expect(loadEnv({ ...base, CLIENT_IP_HEADERS: 'X-Vercel-Forwarded-For, cf-connecting-ip' }).CLIENT_IP_HEADERS).toEqual(H);
    expect(() => loadEnv({ ...base, CLIENT_IP_HEADERS: 'bad header!' })).toThrow(/CLIENT_IP_HEADERS/);
  });
});
