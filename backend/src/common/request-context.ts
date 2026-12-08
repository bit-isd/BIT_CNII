import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  mustChangePassword: boolean;
  permissions: Set<string>;
  roleNames: string[];
}

export interface AuthState {
  user: AuthUser;
  sessionId: string;
  csrfToken: string;
}

export type AppRequest = Request & { auth?: AuthState };

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}

export function clientInfo(req: Request): ClientInfo {
  return {
    ip: (req.ip ?? req.socket?.remoteAddress ?? null)?.slice(0, 64) ?? null,
    userAgent: (req.headers['user-agent'] ?? '').toString().slice(0, 300) || null,
  };
}

/** Injects the authenticated admin user (set by AuthGuard). */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  const req = ctx.switchToHttp().getRequest<AppRequest>();
  return req.auth!.user;
});

/** Injects { ip, userAgent } for audit logging. */
export const Client = createParamDecorator((_data: unknown, ctx: ExecutionContext): ClientInfo => {
  return clientInfo(ctx.switchToHttp().getRequest<Request>());
});
