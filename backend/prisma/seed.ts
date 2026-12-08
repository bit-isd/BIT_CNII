/**
 * Idempotent seed. Safe to run on every deployment:
 *  - permissions are upserted; the Super Administrator role is re-synced to all permissions;
 *  - other roles, lookup lists, the event, agenda and settings are created only when missing,
 *    so changes made by administrators are never overwritten;
 *  - the initial Super Administrator is created only if no active super administrator exists,
 *    using ADMIN_EMAIL / ADMIN_INITIAL_PASSWORD from the environment (never hardcoded).
 */
import { PrismaClient, Prisma } from '@prisma/client';
import { DEFAULT_ROLES, PERMISSION_CATALOGUE, SUPER_ADMIN_ROLE } from '../src/common/permissions';
import { hashPassword, isStrongPassword, PASSWORD_POLICY_MESSAGE } from '../src/common/password';
import { resolveDatabaseUrl } from '../src/common/env';
import {
  AGENDA_SEED,
  DEFAULT_SYSTEM_SETTINGS,
  EVENT_CONTENT,
  EVENT_SEED,
  LOOKUP_SEED,
  REGISTRATION_SETTINGS_SEED,
} from './seed-data';

export async function seed(prisma: PrismaClient, log: (m: string) => void = console.log): Promise<void> {
  // 1. Permissions
  for (const p of PERMISSION_CATALOGUE) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { module: p.module, description: p.description },
      create: p,
    });
  }
  const permissions = await prisma.permission.findMany();
  const permId = new Map(permissions.map((p) => [p.key, p.id]));
  log(`permissions: ${permissions.length}`);

  // 2. Roles
  for (const r of DEFAULT_ROLES) {
    const existing = await prisma.role.findUnique({ where: { name: r.name } });
    if (!existing) {
      await prisma.role.create({
        data: {
          name: r.name,
          description: r.description,
          isSystem: true,
          isSuperAdmin: !!r.isSuperAdmin,
          permissions: { create: r.permissions.map((k) => ({ permissionId: permId.get(k)! })) },
        },
      });
      log(`role created: ${r.name}`);
    } else if (existing.isSuperAdmin) {
      await prisma.rolePermission.createMany({
        data: permissions.map((p) => ({ roleId: existing.id, permissionId: p.id })),
        skipDuplicates: true,
      });
    }
  }

  // 3. Initial Super Administrator
  const superRole = await prisma.role.findUniqueOrThrow({ where: { name: SUPER_ADMIN_ROLE } });
  const activeSuper = await prisma.user.count({
    where: { isActive: true, roles: { some: { roleId: superRole.id } } },
  });
  if (activeSuper === 0) {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_INITIAL_PASSWORD;
    if (!email || !password) {
      log('WARNING: no Super Administrator exists and ADMIN_EMAIL / ADMIN_INITIAL_PASSWORD are not set — skipping.');
    } else if (!isStrongPassword(password)) {
      throw new Error(`ADMIN_INITIAL_PASSWORD is too weak. ${PASSWORD_POLICY_MESSAGE}`);
    } else {
      const user = await prisma.user.upsert({
        where: { email },
        update: { isActive: true },
        create: {
          email,
          fullName: process.env.ADMIN_FULL_NAME?.trim() || 'System Administrator',
          passwordHash: await hashPassword(password),
          mustChangePassword: process.env.NODE_ENV !== 'test',
        },
      });
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: superRole.id } },
        update: {},
        create: { userId: user.id, roleId: superRole.id },
      });
      log(`super administrator ready: ${email} (password change required at first login)`);
    }
  }

  // 4. Lookup lists (options are seeded only when the list itself is first created)
  for (const [ci, c] of LOOKUP_SEED.entries()) {
    const existing = await prisma.lookupCategory.findUnique({ where: { code: c.code } });
    if (existing) continue;
    await prisma.lookupCategory.create({
      data: {
        code: c.code,
        name: c.name,
        description: c.description,
        kind: c.kind,
        isSystem: c.isSystem,
        sortOrder: ci,
        options: {
          create: c.options.map((o, i) =>
            typeof o === 'string'
              ? { label: o, sortOrder: i }
              : { label: o.label, code: o.code, requiresDetail: !!o.requiresDetail, sortOrder: i },
          ),
        },
      },
    });
    log(`lookup list created: ${c.name} (${c.options.length} options)`);
  }

  // 5. Event, registration settings and agenda
  const event = await prisma.event.findUnique({ where: { slug: EVENT_SEED.slug } });
  if (!event) {
    const current = await prisma.event.count({ where: { isCurrent: true } });
    await prisma.event.create({
      data: {
        ...EVENT_SEED,
        isCurrent: current === 0,
        content: EVENT_CONTENT as unknown as Prisma.InputJsonValue,
        registrationSettings: { create: REGISTRATION_SETTINGS_SEED },
        agendaItems: { create: AGENDA_SEED.map((a, i) => ({ ...a, sortOrder: i })) },
      },
    });
    log(`event created: ${EVENT_SEED.shortTitle} with ${AGENDA_SEED.length} agenda items`);
  }

  // 6. System settings
  for (const [key, value] of Object.entries(DEFAULT_SYSTEM_SETTINGS)) {
    await prisma.systemSetting.upsert({
      where: { key },
      update: {},
      create: { key, value: value as Prisma.InputJsonValue },
    });
  }
  log('seed complete');
}

if (require.main === module) {
  const url = resolveDatabaseUrl();
  const prisma = new PrismaClient(url ? { datasources: { db: { url } } } : undefined);
  seed(prisma)
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
