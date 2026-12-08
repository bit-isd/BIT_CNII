import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Normalise a phone number to E.164. Nigerian local formats are accepted:
 *   08031234567, 8031234567, 2348031234567, +234 803 123 4567  →  +2348031234567
 * International numbers must start with "+" or "00".
 * Returns null when the number cannot be interpreted.
 */
export function normalisePhone(raw: string): string | null {
  if (!raw) return null;
  let s = raw.trim().replace(/[\s\-().]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (s.startsWith('+')) {
    const digits = s.slice(1);
    if (!/^\d+$/.test(digits)) return null;
    if (digits.startsWith('234')) return validNg(digits.slice(3));
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  }
  if (!/^\d+$/.test(s)) return null;
  if (s.startsWith('234') && s.length === 13) return validNg(s.slice(3));
  if (s.startsWith('0') && s.length === 11) return validNg(s.slice(1));
  if (s.length === 10 && /^[789]/.test(s)) return validNg(s);
  return null;
}

function validNg(national: string): string | null {
  // Nigerian national significant numbers are 10 digits (mobile 70x/80x/81x/90x/91x…) or 8–9 digit landlines.
  if (!/^[1-9]\d{7,9}$/.test(national)) return null;
  return `+234${national}`;
}

/** Collapse whitespace, strip control characters and angle brackets. */
export function cleanText(value: string): string {
  return value
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Multi-line variant of cleanText that keeps line breaks. */
export function cleanMultiline(value: string): string {
  return value
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\r\n?/g, '\n')
    .trim();
}

export function maskEmail(email: string | null): string | null {
  if (!email) return email;
  const [user, domain] = email.split('@');
  if (!domain) return '***';
  const d = domain.split('.');
  return `${user.slice(0, 1)}***@${d[0].slice(0, 1)}***.${d.slice(1).join('.') || '***'}`;
}

export function maskPhone(phone: string | null): string | null {
  if (!phone) return phone;
  return phone.length <= 7 ? '***' : `${phone.slice(0, 7)}****${phone.slice(-2)}`;
}

export function fullName(p: { firstName: string; middleName?: string | null; lastName: string }): string {
  return [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ');
}

export function displayTitle(p: { title?: { label: string; requiresDetail: boolean } | null; titleOther?: string | null }): string {
  if (!p.title) return '';
  return p.title.requiresDetail ? (p.titleOther ?? '') : p.title.label;
}

export function formatRegistrationNumber(prefix: string, seq: number): string {
  return `${prefix}-${String(seq).padStart(6, '0')}`;
}
