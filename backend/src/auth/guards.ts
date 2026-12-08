import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiCookieAuth, ApiForbiddenResponse, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { AppRequest } from '../common/request-context';
import type { PermissionKey } from '../common/permissions';
import { safeEqual } from '../common/util';
import { CSRF_HEADER, SESSION_COOKIE, SessionService } from './session.service';

const PERMISSIONS_KEY = 'required_permissions';
const ANY_PERMISSION_KEY = 'any_permissions';
const ALLOW_PASSWORD_CHANGE_PENDING = 'allow_pw_pending';
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Authenticates the request from the session cookie and enforces CSRF on unsafe methods.
 * Users who must change their password can only reach endpoints marked @AllowPasswordChangePending().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly sessions: SessionService, private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const state = await this.sessions.resolve(req.cookies?.[SESSION_COOKIE]);
    if (!state) {
      throw new UnauthorizedException({ code: 'SESSION_EXPIRED', message: 'Your session has expired. Please sign in again.' });
    }
    if (!SAFE_METHODS.has(req.method)) {
      const header = req.headers[CSRF_HEADER];
      if (typeof header !== 'string' || !safeEqual(header, state.csrfToken)) {
        throw new ForbiddenException({ code: 'CSRF_INVALID', message: 'Security token missing or invalid. Refresh the page and try again.' });
      }
    }
    const allowPending = this.reflector.getAllAndOverride<boolean>(ALLOW_PASSWORD_CHANGE_PENDING, [ctx.getHandler(), ctx.getClass()]);
    if (state.user.mustChangePassword && !allowPending) {
      throw new ForbiddenException({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'You must change your password before continuing.' });
    }
    req.auth = state;
    return true;
  }
}

/** Enforces that the authenticated user holds ALL (or ANY, for @RequireAnyPermission) listed permissions. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const user = req.auth?.user;
    if (!user) throw new UnauthorizedException();
    const all = this.reflector.getAllAndMerge<string[]>(PERMISSIONS_KEY, [ctx.getClass(), ctx.getHandler()]) ?? [];
    const any = this.reflector.getAllAndOverride<string[]>(ANY_PERMISSION_KEY, [ctx.getHandler(), ctx.getClass()]) ?? [];
    const ok = all.every((p) => user.permissions.has(p)) && (any.length === 0 || any.some((p) => user.permissions.has(p)));
    if (!ok) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You do not have permission to perform this action.' });
    }
    return true;
  }
}

/** Require an authenticated admin session (plus optional permissions) for a controller or handler. */
export function Authenticated(...permissions: PermissionKey[]) {
  return applyDecorators(
    SetMetadata(PERMISSIONS_KEY, permissions),
    UseGuards(AuthGuard, PermissionsGuard),
    ApiCookieAuth(),
    ApiUnauthorizedResponse({ description: 'Not signed in or session expired' }),
    ApiForbiddenResponse({ description: 'Missing permission or CSRF token' }),
  );
}

export const RequirePermissions = (...permissions: PermissionKey[]) => SetMetadata(PERMISSIONS_KEY, permissions);
export const RequireAnyPermission = (...permissions: PermissionKey[]) => SetMetadata(ANY_PERMISSION_KEY, permissions);
export const AllowPasswordChangePending = () => SetMetadata(ALLOW_PASSWORD_CHANGE_PENDING, true);
