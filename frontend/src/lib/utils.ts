import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const EVENT_TZ = 'Africa/Lagos';

export function formatDate(d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { dateStyle: 'full' }) {
  if (!d) return '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: EVENT_TZ, ...opts }).format(new Date(d));
}

export function formatTime(d: string | Date | null | undefined) {
  if (!d) return '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: EVENT_TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(d)).toUpperCase();
}

export function formatDateTime(d: string | Date | null | undefined) {
  if (!d) return '';
  return new Intl.DateTimeFormat('en-GB', { timeZone: EVENT_TZ, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(d));
}

/** "09:30" → "9:30 AM" */
export function formatHHmm(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

/** Event-local date for <input type="date"> values. */
export function lagosYmd(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: EVENT_TZ }).format(d);
}

/** ISO instant → value for <input type="datetime-local"> in Africa/Lagos (UTC+1, no DST). */
export function toLagosInput(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(new Date(iso).getTime() + 60 * 60_000);
  return d.toISOString().slice(0, 16);
}

/** datetime-local value interpreted in Africa/Lagos → ISO instant. */
export function fromLagosInput(v: string) {
  return v ? new Date(`${v}:00+01:00`).toISOString() : null;
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1048576).toFixed(1)} MB`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
}
