/**
 * Thin fetch wrapper for the REST API.
 *  - Same-origin requests carry the HTTP-only session cookie automatically.
 *  - Unsafe methods send X-CSRF-Token, read from the (non-HTTP-only) bitcnii_csrf cookie.
 *  - Errors are normalised into ApiError with field-level messages for forms.
 */
export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '/api/v1';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields?: Record<string, string>,
    public details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const SESSION_EXPIRED_EVENT = 'bitcnii:session-expired';

function csrfToken(): string | undefined {
  const m = document.cookie.match(/(?:^|;\s*)bitcnii_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : undefined;
}

type Query = Record<string, string | number | boolean | string[] | undefined | null>;

export function toQuery(params?: Query): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v)) {
      if (v.length) sp.set(k, v.join(','));
    } else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  /** Do not broadcast a session-expired event on 401 (used by the initial /auth/me probe and login). */
  silent401?: boolean;
}

async function raw(path: string, opts: RequestOptions = {}): Promise<Response> {
  const method = opts.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  let body: BodyInit | undefined;
  if (opts.body instanceof FormData) body = opts.body;
  else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  if (method !== 'GET') {
    const t = csrfToken();
    if (t) headers['X-CSRF-Token'] = t;
  }
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}${toQuery(opts.query)}`, { method, headers, body, credentials: 'same-origin', signal: opts.signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your internet connection and try again.');
  }
  if (!res.ok) {
    let payload: { error?: { code?: string; message?: string; fields?: Record<string, string>; details?: Record<string, unknown> } } = {};
    try {
      payload = await res.json();
    } catch {
      /* non-JSON error */
    }
    const err = payload.error ?? {};
    const apiErr = new ApiError(res.status, err.code ?? 'ERROR', err.message ?? `Request failed (${res.status})`, err.fields, err.details);
    if (res.status === 401 && !opts.silent401) window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT, { detail: apiErr.code }));
    throw apiErr;
  }
  return res;
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const res = await raw(path, opts);
  if (res.status === 204) return undefined as T;
  const json = await res.json();
  return json.data as T;
}

export async function apiWithMeta<T, M>(path: string, opts: RequestOptions = {}): Promise<{ data: T; meta: M }> {
  const res = await raw(path, opts);
  return res.json();
}

/** Download a file response (exports, documents) and trigger a browser save. */
export async function downloadFile(path: string, opts: RequestOptions = {}, fallbackName = 'download'): Promise<string> {
  const res = await raw(path, opts);
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition') ?? '';
  const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
  const plain = /filename="([^"]+)"/i.exec(cd);
  const name = star ? decodeURIComponent(star[1]) : plain ? plain[1] : fallbackName;
  saveBlob(blob, name);
  return name;
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function errorMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}
