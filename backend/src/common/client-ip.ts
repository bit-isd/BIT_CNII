import type { NextFunction, Request, Response } from 'express';
import { isIP } from 'node:net';

/**
 * Some hosts put the visitor's address in a header of their own, set by a proxy the visitor cannot
 * bypass on the normal path (Vercel: `x-vercel-forwarded-for`; Cloudflare: `cf-connecting-ip`).
 * When CLIENT_IP_HEADERS lists such headers, the first one holding a valid IP address becomes `req.ip`,
 * which the rate limiter, sessions and the audit log all use. Otherwise Express's TRUST_PROXY logic applies.
 *
 * Only list headers that the hosting set-up overwrites on every request: a header a visitor can send
 * unchanged to the server would let them choose the address the rate limits see.
 */
export function clientIpFromHeaders(req: Pick<Request, 'headers'>, headers: string[]): string | undefined {
  for (const name of headers) {
    const raw = req.headers[name];
    const first = (Array.isArray(raw) ? raw[0] : raw)?.split(',')[0]?.trim();
    if (first && isIP(first)) return first;
  }
  return undefined;
}

export function clientIpMiddleware(headers: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const ip = clientIpFromHeaders(req, headers);
    // req.ip is a getter on Express's request prototype; an own property on this request takes precedence.
    if (ip) Object.defineProperty(req, 'ip', { value: ip, configurable: true, enumerable: true });
    next();
  };
}
