import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { env } from '../common/env';
import { randomToken, sha256 } from '../common/util';
import type { AuthState, ClientInfo } from '../common/request-context';

export const SESSION_COOKIE = 'bitcnii_sid';
export const CSRF_COOKIE = 'bitcnii_csrf';
export const CSRF_HEADER = 'x-csrf-token';

const TOUCH_INTERVAL_MS = 30_000;

@Injectable()
export class SessionService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, client: ClientInfo): Promise<{ token: string; csrfToken: string; sessionId: string }> {
    const token = randomToken(32);
    const csrfToken = randomToken(24);
    const expiresAt = new Date(Date.now() + env().SESSION_ABSOLUTE_HOURS * 3600_000);
    const session = await this.prisma.session.create({
      data: { tokenHash: sha256(token), csrfToken, userId, expiresAt, ipAddress: client.ip, userAgent: client.userAgent },
    });
    return { token, csrfToken, sessionId: session.id };
  }

  /** Resolve a cookie token to an authenticated state, enforcing idle and absolute expiry. */
  async resolve(token: string | undefined): Promise<AuthState | null> {
    if (!token || token.length > 100) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: sha256(token) },
      include: {
        user: {
          include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
        },
      },
    });
    if (!session || session.revokedAt) return null;
    const now = Date.now();
    const idleLimit = env().SESSION_IDLE_MINUTES * 60_000;
    if (session.expiresAt.getTime() <= now || now - session.lastSeenAt.getTime() > idleLimit) {
      await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date() } }).catch(() => undefined);
      return null;
    }
    if (!session.user.isActive) return null;

    if (now - session.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
      await this.prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
    }

    const permissions = new Set<string>();
    let isSuperAdmin = false;
    for (const ur of session.user.roles) {
      if (ur.role.isSuperAdmin) isSuperAdmin = true;
      for (const rp of ur.role.permissions) permissions.add(rp.permission.key);
    }
    return {
      sessionId: session.id,
      csrfToken: session.csrfToken,
      user: {
        id: session.user.id,
        email: session.user.email,
        fullName: session.user.fullName,
        isSuperAdmin,
        mustChangePassword: session.user.mustChangePassword,
        permissions,
        roleNames: session.user.roles.map((r) => r.role.name),
      },
    };
  }

  async revoke(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  async revokeAllForUser(userId: string, exceptSessionId?: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
      data: { revokedAt: new Date() },
    });
  }

  /** Remove sessions that expired or were revoked more than a day ago. */
  async purge(): Promise<number> {
    const cutoff = new Date(Date.now() - 24 * 3600_000);
    const res = await this.prisma.session.deleteMany({
      where: { OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }] },
    });
    return res.count;
  }

  setCookies(res: Response, token: string, csrfToken: string): void {
    const secure = env().COOKIE_SECURE || env().NODE_ENV === 'production';
    // Session cookie: HTTP-only, sent only to the API, SameSite=Strict. Lifetime is enforced server-side.
    res.cookie(SESSION_COOKIE, token, { httpOnly: true, secure, sameSite: 'strict', path: '/api' });
    // CSRF cookie: readable by the SPA, echoed back in the X-CSRF-Token header (synchroniser token).
    res.cookie(CSRF_COOKIE, csrfToken, { httpOnly: false, secure, sameSite: 'strict', path: '/' });
  }

  clearCookies(res: Response): void {
    res.clearCookie(SESSION_COOKIE, { path: '/api' });
    res.clearCookie(CSRF_COOKIE, { path: '/' });
  }
}
