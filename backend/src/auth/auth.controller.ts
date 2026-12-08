import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { AuthService } from './auth.service';
import { AllowPasswordChangePending, Authenticated } from './guards';
import { SessionService } from './session.service';
import { Client, type AppRequest, type ClientInfo, type AuthState } from '../common/request-context';
import { ZodPipe } from '../common/validation';
import { cleanText } from '../common/util';
import { PrismaService } from '../prisma/prisma.service';

const LoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(254),
  password: z.string().min(1, 'Password is required').max(128),
});
const ForgotSchema = z.object({ email: z.string().trim().email('Enter a valid email address').max(254) });
const ResetSchema = z.object({ token: z.string().min(20).max(100), password: z.string().min(1).max(128) });
const ChangeSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(1).max(128) });
const ProfileSchema = z.object({
  fullName: z.string().transform(cleanText).pipe(z.string().min(2, 'Name is too short').max(150)),
  phone: z.string().max(20).optional().nullable(),
});

export function serializeAuth(state: AuthState) {
  return {
    id: state.user.id,
    email: state.user.email,
    fullName: state.user.fullName,
    roles: state.user.roleNames,
    isSuperAdmin: state.user.isSuperAdmin,
    mustChangePassword: state.user.mustChangePassword,
    permissions: [...state.user.permissions].sort(),
    csrfToken: state.csrfToken,
  };
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly prisma: PrismaService,
  ) {}

  /** Strict per-IP limit on top of per-account lockout (credential-stuffing protection). */
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async login(@Body(new ZodPipe(LoginSchema)) body: z.infer<typeof LoginSchema>, @Client() client: ClientInfo, @Res({ passthrough: true }) res: Response) {
    const { token, csrfToken } = await this.auth.login(body.email, body.password, client);
    this.sessions.setCookies(res, token, csrfToken);
    const state = await this.sessions.resolve(token);
    return { data: serializeAuth(state!) };
  }

  @Post('logout')
  @HttpCode(200)
  @Authenticated()
  @AllowPasswordChangePending()
  async logout(@Req() req: AppRequest, @Client() client: ClientInfo, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.auth!, client);
    this.sessions.clearCookies(res);
    return { data: { ok: true } };
  }

  @Get('me')
  @Authenticated()
  @AllowPasswordChangePending()
  async me(@Req() req: AppRequest) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: req.auth!.user.id }, select: { phone: true, lastLoginAt: true } });
    return { data: { ...serializeAuth(req.auth!), phone: user.phone, lastLoginAt: user.lastLoginAt } };
  }

  @Post('password/forgot')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  async forgot(@Body(new ZodPipe(ForgotSchema)) body: z.infer<typeof ForgotSchema>, @Client() client: ClientInfo) {
    await this.auth.requestPasswordReset(body.email, client);
    return { data: { ok: true, message: 'If an account exists for that email, a reset link has been sent.' } };
  }

  @Post('password/reset')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  async reset(@Body(new ZodPipe(ResetSchema)) body: z.infer<typeof ResetSchema>, @Client() client: ClientInfo) {
    await this.auth.resetPassword(body.token, body.password, client);
    return { data: { ok: true } };
  }

  @Post('password/change')
  @HttpCode(200)
  @Authenticated()
  @AllowPasswordChangePending()
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  async change(@Req() req: AppRequest, @Body(new ZodPipe(ChangeSchema)) body: z.infer<typeof ChangeSchema>, @Client() client: ClientInfo) {
    await this.auth.changePassword(req.auth!, body.currentPassword, body.newPassword, client);
    const state = await this.sessions.resolve(req.cookies?.bitcnii_sid);
    return { data: serializeAuth(state!) };
  }

  @Patch('profile')
  @Authenticated()
  async profile(@Req() req: AppRequest, @Body(new ZodPipe(ProfileSchema)) body: z.infer<typeof ProfileSchema>, @Client() client: ClientInfo) {
    const user = await this.auth.updateProfile(req.auth!, body, client);
    return { data: { fullName: user.fullName, phone: user.phone } };
  }
}
