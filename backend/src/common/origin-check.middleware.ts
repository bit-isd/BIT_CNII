import { ForbiddenException, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { env } from './env';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Defence-in-depth CSRF protection: state-changing requests that carry an Origin (or Referer) header
 * must come from an allowed origin. Complements SameSite=Strict cookies and the X-CSRF-Token check.
 */
@Injectable()
export class OriginCheckMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction) {
    if (SAFE.has(req.method)) return next();
    const origin = req.headers.origin ?? refererOrigin(req.headers.referer);
    if (!origin) return next(); // non-browser clients (curl, tests) send neither header
    const allowed = new Set([...env().corsOrigins, new URL(env().PUBLIC_APP_URL).origin]);
    const host = req.headers.host;
    if (allowed.has(origin) || (host && (origin === `https://${host}` || origin === `http://${host}`))) return next();
    throw new ForbiddenException({ code: 'ORIGIN_NOT_ALLOWED', message: 'Request origin not allowed.' });
  }
}

function refererOrigin(ref: string | undefined): string | undefined {
  if (!ref) return undefined;
  try {
    return new URL(ref).origin;
  } catch {
    return undefined;
  }
}
