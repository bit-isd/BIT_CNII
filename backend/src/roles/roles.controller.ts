import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Authenticated, RequireAnyPermission } from '../auth/guards';
import { AuditService } from '../audit-logs/audit.service';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { cleanText } from '../common/util';
import { ZodPipe } from '../common/validation';
import { PrismaService } from '../prisma/prisma.service';

const RoleSchema = z.object({
  name: z.string().transform(cleanText).pipe(z.string().min(2).max(80)),
  description: z.preprocess((v) => (v === '' ? null : v), z.string().transform(cleanText).pipe(z.string().max(500)).nullable().optional()),
  permissionKeys: z.array(z.string().max(80)).max(100),
});

@ApiTags('admin: roles & permissions')
@Controller('admin')
export class RolesController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get('permissions')
  @Authenticated(P.ROLES_MANAGE)
  async permissions() {
    return { data: await this.prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { key: 'asc' }] }) };
  }

  /** Readable by user managers (to assign roles) and role managers. */
  @Get('roles')
  @Authenticated()
  @RequireAnyPermission(P.USERS_READ, P.ROLES_MANAGE)
  async list() {
    const roles = await this.prisma.role.findMany({
      orderBy: [{ isSuperAdmin: 'desc' }, { isSystem: 'desc' }, { name: 'asc' }],
      include: { permissions: { include: { permission: true } }, _count: { select: { users: true } } },
    });
    return {
      data: roles.map((r) => ({
        id: r.id, name: r.name, description: r.description, isSystem: r.isSystem, isSuperAdmin: r.isSuperAdmin,
        userCount: r._count.users, permissionKeys: r.permissions.map((p) => p.permission.key).sort(),
      })),
    };
  }

  private async resolvePermissions(keys: string[], actor: AuthUser) {
    const perms = await this.prisma.permission.findMany({ where: { key: { in: keys } } });
    if (perms.length !== new Set(keys).size) throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Unknown permission key.', fields: { permissionKeys: 'Unknown permission' } });
    if (!actor.isSuperAdmin) {
      const missing = keys.filter((k) => !actor.permissions.has(k));
      if (missing.length) throw new ForbiddenException({ code: 'FORBIDDEN', message: `You cannot grant permissions you do not hold: ${missing.join(', ')}` });
    }
    return perms;
  }

  @Post('roles')
  @Authenticated(P.ROLES_MANAGE)
  async create(@Body(new ZodPipe(RoleSchema)) body: z.infer<typeof RoleSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    const perms = await this.resolvePermissions(body.permissionKeys, u);
    if (await this.prisma.role.findUnique({ where: { name: body.name } })) throw new ConflictException({ code: 'NAME_TAKEN', message: 'A role with this name exists.', fields: { name: 'Already exists' } });
    const role = await this.prisma.role.create({
      data: { name: body.name, description: body.description ?? null, permissions: { create: perms.map((p) => ({ permissionId: p.id })) } },
    });
    await this.audit.log({ action: 'role.created', actor: u, client: c, resourceType: 'role', resourceId: role.id, metadata: { name: role.name, permissions: body.permissionKeys } });
    return { data: role };
  }

  @Patch('roles/:id')
  @Authenticated(P.ROLES_MANAGE)
  async update(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(RoleSchema)) body: z.infer<typeof RoleSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    const role = await this.prisma.role.findUnique({ where: { id }, include: { permissions: { include: { permission: true } } } });
    if (!role) throw new NotFoundException();
    if (role.isSuperAdmin) throw new ForbiddenException({ code: 'IMMUTABLE_ROLE', message: 'The Super Administrator role always has every permission and cannot be edited.' });
    const before = role.permissions.map((p) => p.permission.key);
    // Changing a role also changes what its holders can do: the actor must hold every permission added or removed.
    const touched = [...body.permissionKeys.filter((k) => !before.includes(k)), ...before.filter((k) => !body.permissionKeys.includes(k))];
    await this.resolvePermissions(touched, u);
    const perms = await this.resolvePermissions(body.permissionKeys, u);
    if (body.name !== role.name && (await this.prisma.role.findUnique({ where: { name: body.name } }))) {
      throw new ConflictException({ code: 'NAME_TAKEN', message: 'A role with this name exists.', fields: { name: 'Already exists' } });
    }
    await this.prisma.$transaction([
      this.prisma.role.update({ where: { id }, data: { name: body.name, description: body.description ?? null } }),
      this.prisma.rolePermission.deleteMany({ where: { roleId: id } }),
      this.prisma.rolePermission.createMany({ data: perms.map((p) => ({ roleId: id, permissionId: p.id })) }),
    ]);
    await this.audit.log({
      action: 'role.updated', actor: u, client: c, resourceType: 'role', resourceId: id,
      metadata: { name: body.name, added: body.permissionKeys.filter((k) => !before.includes(k)), removed: before.filter((k) => !body.permissionKeys.includes(k)) },
    });
    return { data: { ok: true } };
  }

  @Delete('roles/:id')
  @HttpCode(200)
  @Authenticated(P.ROLES_MANAGE)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    const role = await this.prisma.role.findUnique({ where: { id }, include: { _count: { select: { users: true } } } });
    if (!role) throw new NotFoundException();
    if (role.isSystem) throw new ConflictException({ code: 'SYSTEM_ROLE', message: 'Default system roles cannot be deleted.' });
    if (role._count.users > 0) throw new ConflictException({ code: 'IN_USE', message: 'Remove this role from all users before deleting it.' });
    await this.prisma.role.delete({ where: { id } });
    await this.audit.log({ action: 'role.deleted', actor: u, client: c, resourceType: 'role', resourceId: id, metadata: { name: role.name } });
    return { data: { ok: true } };
  }
}
