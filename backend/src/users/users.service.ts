import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit-logs/audit.service';
import { AuthService } from '../auth/auth.service';
import { SessionService } from '../auth/session.service';
import { MailService } from '../common/mail.service';
import { hashPassword, isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../common/password';
import type { AuthUser, ClientInfo } from '../common/request-context';
import { randomToken } from '../common/util';

const SETUP_LINK_MINUTES = 72 * 60;

const userInclude = {
  roles: { include: { role: { include: { permissions: { include: { permission: { select: { key: true } } } } } } } },
} satisfies Prisma.UserInclude;
type UserWithRoles = Prisma.UserGetPayload<{ include: typeof userInclude }>;

function effectivePermissions(u: UserWithRoles): Set<string> {
  return new Set(u.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key)));
}
const isSuper = (u: UserWithRoles) => u.roles.some((r) => r.role.isSuperAdmin);

export function serializeUser(u: UserWithRoles) {
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    phone: u.phone,
    isActive: u.isActive,
    mustChangePassword: u.mustChangePassword,
    locked: !!u.lockedUntil && u.lockedUntil > new Date(),
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
    roles: u.roles.map((r) => ({ id: r.role.id, name: r.role.name, isSuperAdmin: r.role.isSuperAdmin })),
  };
}

/**
 * Privilege-escalation rules (enforced server-side):
 *  - only Super Administrators may create, edit or assign the Super Administrator role;
 *  - an administrator can only assign roles whose permissions they themselves hold;
 *  - an administrator cannot manage an account that holds permissions they do not have;
 *  - administrators cannot deactivate themselves or change their own roles;
 *  - the last active Super Administrator cannot be deactivated or demoted.
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly mail: MailService,
  ) {}

  async list() {
    const users = await this.prisma.user.findMany({ include: userInclude, orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }] });
    return users.map(serializeUser);
  }

  private async load(id: string): Promise<UserWithRoles> {
    const u = await this.prisma.user.findUnique({ where: { id }, include: userInclude });
    if (!u) throw new NotFoundException({ code: 'NOT_FOUND', message: 'User not found.' });
    return u;
  }

  private assertCanManage(actor: AuthUser, target: UserWithRoles) {
    if (actor.isSuperAdmin) return;
    if (isSuper(target)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only a Super Administrator can manage Super Administrator accounts.' });
    const missing = [...effectivePermissions(target)].filter((p) => !actor.permissions.has(p));
    if (missing.length) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You cannot manage an account with more privileges than your own.' });
  }

  private async assertAssignableRoles(actor: AuthUser, roleIds: string[]) {
    const roles = await this.prisma.role.findMany({ where: { id: { in: roleIds } }, include: { permissions: { include: { permission: true } } } });
    if (roles.length !== new Set(roleIds).size) throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'One or more roles do not exist.', fields: { roleIds: 'Invalid role' } });
    if (actor.isSuperAdmin) return roles;
    for (const r of roles) {
      if (r.isSuperAdmin) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only a Super Administrator can assign the Super Administrator role.' });
      if (r.permissions.some((rp) => !actor.permissions.has(rp.permission.key))) {
        throw new ForbiddenException({ code: 'FORBIDDEN', message: `You cannot assign the "${r.name}" role because it grants permissions you do not hold.` });
      }
    }
    return roles;
  }

  private async activeSuperAdminCount(excludeUserId?: string) {
    return this.prisma.user.count({
      where: { isActive: true, roles: { some: { role: { isSuperAdmin: true } } }, ...(excludeUserId ? { id: { not: excludeUserId } } : {}) },
    });
  }

  async create(
    data: { email: string; fullName: string; phone?: string | null; roleIds: string[]; password?: string },
    actor: AuthUser,
    client: ClientInfo,
  ) {
    const roles = await this.assertAssignableRoles(actor, data.roleIds);
    if (data.password && !isStrongPassword(data.password)) {
      throw new BadRequestException({ code: 'WEAK_PASSWORD', message: PASSWORD_POLICY_MESSAGE, fields: { password: PASSWORD_POLICY_MESSAGE } });
    }
    const exists = await this.prisma.user.findUnique({ where: { email: data.email } });
    if (exists) throw new ConflictException({ code: 'EMAIL_TAKEN', message: 'An account with this email already exists.', fields: { email: 'Already in use' } });

    const user = await this.prisma.user.create({
      data: {
        email: data.email,
        fullName: data.fullName,
        phone: data.phone ?? null,
        // Without an initial password the account gets an unusable random hash until the setup link is used.
        passwordHash: await hashPassword(data.password ?? randomToken(32)),
        mustChangePassword: true,
        createdById: actor.id,
        roles: { create: roles.map((r) => ({ roleId: r.id, assignedById: actor.id })) },
      },
      include: userInclude,
    });
    let setupLink: string | null = null;
    if (!data.password) {
      setupLink = await this.auth.createResetLink(user.id, client.ip, SETUP_LINK_MINUTES);
      await this.mail.send(
        user.email,
        'Your BIT–CNII 2026 admin portal account',
        `Hello ${user.fullName},\n\nAn administrator account has been created for you. Set your password within 72 hours:\n\n${setupLink}\n`,
      );
    }
    await this.audit.log({ action: 'user.created', actor, client, resourceType: 'user', resourceId: user.id, metadata: { email: user.email, roles: roles.map((r) => r.name) } });
    return { user: serializeUser(user), setupLink, emailed: !data.password && this.mail.enabled };
  }

  async update(
    id: string,
    data: { fullName?: string; phone?: string | null; isActive?: boolean; roleIds?: string[] },
    actor: AuthUser,
    client: ClientInfo,
  ) {
    const target = await this.load(id);
    this.assertCanManage(actor, target);
    const self = id === actor.id;
    if (self && data.isActive === false) throw new BadRequestException({ code: 'SELF_DEACTIVATE', message: 'You cannot deactivate your own account.' });
    if (self && data.roleIds) throw new BadRequestException({ code: 'SELF_ROLES', message: 'You cannot change your own roles.' });

    let newRoles: Awaited<ReturnType<UsersService['assertAssignableRoles']>> | undefined;
    if (data.roleIds) {
      if (data.roleIds.length === 0) throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Assign at least one role.', fields: { roleIds: 'Required' } });
      newRoles = await this.assertAssignableRoles(actor, data.roleIds);
      // Removing roles is also an assignment change: the actor must be allowed to assign the removed roles too.
      const removed = target.roles.filter((r) => !data.roleIds!.includes(r.roleId)).map((r) => r.roleId);
      if (removed.length) await this.assertAssignableRoles(actor, removed);
    }
    const losesSuper = isSuper(target) && (data.isActive === false || (newRoles && !newRoles.some((r) => r.isSuperAdmin)));
    if (losesSuper && (await this.activeSuperAdminCount(id)) === 0) {
      throw new BadRequestException({ code: 'LAST_SUPER_ADMIN', message: 'At least one active Super Administrator must remain.' });
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: { fullName: data.fullName, phone: data.phone === undefined ? undefined : data.phone, isActive: data.isActive },
      });
      if (newRoles) {
        await tx.userRole.deleteMany({ where: { userId: id, roleId: { notIn: newRoles.map((r) => r.id) } } });
        await tx.userRole.createMany({ data: newRoles.map((r) => ({ userId: id, roleId: r.id, assignedById: actor.id })), skipDuplicates: true });
      }
    });
    if (data.isActive === false || newRoles) await this.sessions.revokeAllForUser(id);

    const after = await this.load(id);
    const action =
      data.isActive === false && target.isActive ? 'user.deactivated'
      : data.isActive === true && !target.isActive ? 'user.activated'
      : newRoles ? 'user.roles_changed'
      : 'user.updated';
    await this.audit.log({
      action, actor, client, resourceType: 'user', resourceId: id,
      metadata: {
        email: after.email,
        ...(newRoles ? { rolesBefore: target.roles.map((r) => r.role.name), rolesAfter: after.roles.map((r) => r.role.name) } : {}),
      },
    });
    return serializeUser(after);
  }

  async resetPassword(id: string, actor: AuthUser, client: ClientInfo) {
    const target = await this.load(id);
    this.assertCanManage(actor, target);
    if (!target.isActive) throw new BadRequestException({ code: 'INACTIVE', message: 'Activate the account before resetting its password.' });
    const link = await this.auth.createResetLink(id, client.ip, 24 * 60);
    await this.prisma.user.update({ where: { id }, data: { mustChangePassword: true } });
    await this.sessions.revokeAllForUser(id);
    const emailed = await this.mail.send(target.email, 'BIT–CNII 2026 admin portal: password reset', `Hello ${target.fullName},\n\nAn administrator reset your password. Choose a new one within 24 hours:\n\n${link}\n`);
    await this.audit.log({ action: 'user.password_reset_by_admin', actor, client, resourceType: 'user', resourceId: id, metadata: { email: target.email } });
    return { resetLink: link, emailed };
  }

  async unlock(id: string, actor: AuthUser, client: ClientInfo) {
    const target = await this.load(id);
    this.assertCanManage(actor, target);
    await this.prisma.user.update({ where: { id }, data: { lockedUntil: null, failedLoginCount: 0 } });
    await this.audit.log({ action: 'user.unlocked', actor, client, resourceType: 'user', resourceId: id, metadata: { email: target.email } });
  }
}
