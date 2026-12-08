import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit-logs/audit.service';
import { MailService } from '../common/mail.service';
import { env } from '../common/env';
import { dummyHash, hashPassword, isStrongPassword, PASSWORD_POLICY_MESSAGE, verifyPassword } from '../common/password';
import { randomToken, sha256 } from '../common/util';
import type { AuthState, ClientInfo } from '../common/request-context';
import { SessionService } from './session.service';

const RESET_TOKEN_MINUTES = 30;
const GENERIC_LOGIN_ERROR = 'Invalid email or password.';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async login(emailRaw: string, password: string, client: ClientInfo) {
    const email = emailRaw.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      await verifyPassword(await dummyHash(), password); // equalise timing
      await this.audit.log({ action: 'auth.login_failed', actorEmail: email, success: false, client, metadata: { reason: 'unknown_user' } });
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: GENERIC_LOGIN_ERROR });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.audit.log({ action: 'auth.login_failed', actor: user, success: false, client, metadata: { reason: 'locked' } });
      const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new UnauthorizedException({
        code: 'ACCOUNT_LOCKED',
        message: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
      });
    }

    const valid = await verifyPassword(user.passwordHash, password);
    if (!valid || !user.isActive) {
      if (!valid) {
        const failed = user.failedLoginCount + 1;
        const lock = failed >= env().LOGIN_MAX_ATTEMPTS;
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginCount: lock ? 0 : failed,
            lockedUntil: lock ? new Date(Date.now() + env().LOGIN_LOCK_MINUTES * 60_000) : undefined,
          },
        });
        if (lock) await this.audit.log({ action: 'auth.account_locked', actor: user, success: false, client });
      }
      await this.audit.log({
        action: 'auth.login_failed',
        actor: user,
        success: false,
        client,
        metadata: { reason: valid ? 'inactive' : 'bad_password' },
      });
      throw new UnauthorizedException({
        code: valid ? 'ACCOUNT_INACTIVE' : 'INVALID_CREDENTIALS',
        message: valid ? 'This account has been deactivated. Contact a system administrator.' : GENERIC_LOGIN_ERROR,
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    const session = await this.sessions.create(user.id, client);
    await this.audit.log({ action: 'auth.login', actor: user, client, resourceType: 'session', resourceId: session.sessionId });
    return session;
  }

  async logout(state: AuthState, client: ClientInfo): Promise<void> {
    await this.sessions.revoke(state.sessionId);
    await this.audit.log({ action: 'auth.logout', actor: state.user, client });
  }

  /** Always resolves the same way whether or not the account exists (no user enumeration). */
  async requestPasswordReset(emailRaw: string, client: ClientInfo): Promise<void> {
    const email = emailRaw.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      await this.audit.log({ action: 'auth.password_reset_requested', actorEmail: email, success: false, client });
      return;
    }
    const link = await this.createResetLink(user.id, client.ip);
    await this.mail.send(
      user.email,
      'BIT–CNII 2026 admin portal: password reset',
      `Hello ${user.fullName},\n\nA password reset was requested for your administrator account.\n` +
        `Open this link within ${RESET_TOKEN_MINUTES} minutes to choose a new password:\n\n${link}\n\n` +
        'If you did not request this, you can ignore this email.',
    );
    await this.audit.log({ action: 'auth.password_reset_requested', actor: user, client });
  }

  /** Creates a single-use reset link (also used by administrators to reset another user's password). */
  async createResetLink(userId: string, ip: string | null, minutes = RESET_TOKEN_MINUTES): Promise<string> {
    const token = randomToken(32);
    await this.prisma.passwordResetToken.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
    await this.prisma.passwordResetToken.create({
      data: { userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + minutes * 60_000), requestedIp: ip },
    });
    return `${env().PUBLIC_APP_URL.replace(/\/$/, '')}/admin/reset-password?token=${encodeURIComponent(token)}`;
  }

  async resetPassword(token: string, newPassword: string, client: ClientInfo): Promise<void> {
    if (!isStrongPassword(newPassword)) throw new BadRequestException({ code: 'WEAK_PASSWORD', message: PASSWORD_POLICY_MESSAGE });
    const record = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: true } });
    if (!record || record.usedAt || record.expiresAt < new Date() || !record.user.isActive) {
      throw new BadRequestException({ code: 'INVALID_TOKEN', message: 'This reset link is invalid or has expired. Request a new one.' });
    }
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: {
          passwordHash: await hashPassword(newPassword),
          mustChangePassword: false,
          failedLoginCount: 0,
          lockedUntil: null,
          passwordChangedAt: new Date(),
        },
      }),
    ]);
    await this.sessions.revokeAllForUser(record.userId);
    await this.audit.log({ action: 'auth.password_reset', actor: record.user, client });
  }

  async changePassword(state: AuthState, current: string, next: string, client: ClientInfo): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: state.user.id } });
    if (!(await verifyPassword(user.passwordHash, current))) {
      await this.audit.log({ action: 'auth.password_change_failed', actor: user, success: false, client });
      throw new BadRequestException({ code: 'INVALID_PASSWORD', message: 'Your current password is incorrect.', fields: { currentPassword: 'Incorrect password' } });
    }
    if (!isStrongPassword(next)) throw new BadRequestException({ code: 'WEAK_PASSWORD', message: PASSWORD_POLICY_MESSAGE, fields: { newPassword: PASSWORD_POLICY_MESSAGE } });
    if (current === next) throw new BadRequestException({ code: 'SAME_PASSWORD', message: 'Choose a password different from the current one.', fields: { newPassword: 'Must differ from current password' } });
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(next), mustChangePassword: false, passwordChangedAt: new Date() },
    });
    await this.sessions.revokeAllForUser(user.id, state.sessionId);
    await this.audit.log({ action: 'auth.password_changed', actor: user, client });
  }

  async updateProfile(state: AuthState, data: { fullName: string; phone?: string | null }, client: ClientInfo) {
    const user = await this.prisma.user.update({ where: { id: state.user.id }, data: { fullName: data.fullName, phone: data.phone ?? null } });
    await this.audit.log({ action: 'auth.profile_updated', actor: user, client, resourceType: 'user', resourceId: user.id });
    return user;
  }

  assertNotPending(state: AuthState): void {
    if (state.user.mustChangePassword) throw new ForbiddenException({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Change your password first.' });
  }
}
