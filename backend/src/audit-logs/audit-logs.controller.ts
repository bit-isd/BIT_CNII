import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { Authenticated } from '../auth/guards';
import { PERMISSIONS as P } from '../common/permissions';
import { pageQuery, ZodPipe } from '../common/validation';
import { PrismaService } from '../prisma/prisma.service';
import { dayEnd, dayStart } from '../participants/participant-query';

const ymd = z.preprocess((v) => (v === '' ? undefined : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional());
const AuditQuery = z.object({
  ...pageQuery,
  action: z.string().trim().max(80).optional(),
  userId: z.preprocess((v) => (v === '' ? undefined : v), z.string().uuid().optional()),
  resourceType: z.string().trim().max(60).optional(),
  resourceId: z.string().trim().max(80).optional(),
  success: z.enum(['true', 'false']).optional(),
  q: z.string().trim().max(100).optional(),
  from: ymd,
  to: ymd,
});

/** Read-only: there are no endpoints to modify or delete audit entries, and the database blocks UPDATE/DELETE. */
@ApiTags('admin: audit logs')
@Controller('admin/audit-logs')
@Authenticated(P.AUDIT_READ)
export class AuditLogsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query(new ZodPipe(AuditQuery)) q: z.infer<typeof AuditQuery>) {
    const where: Prisma.AuditLogWhereInput = {
      ...(q.action ? { action: { startsWith: q.action } } : {}),
      ...(q.userId ? { userId: q.userId } : {}),
      ...(q.resourceType ? { resourceType: q.resourceType } : {}),
      ...(q.resourceId ? { resourceId: q.resourceId } : {}),
      ...(q.success ? { success: q.success === 'true' } : {}),
      ...(q.q ? { OR: [{ actorEmail: { contains: q.q, mode: 'insensitive' } }, { action: { contains: q.q, mode: 'insensitive' } }, { ipAddress: { contains: q.q } }] } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: dayStart(q.from) } : {}), ...(q.to ? { lte: dayEnd(q.to) } : {}) } } : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: { user: { select: { fullName: true } } },
      }),
    ]);
    return {
      data: rows.map((r) => ({ ...r, id: r.id.toString(), userName: r.user?.fullName ?? null, user: undefined })),
      meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) },
    };
  }

  @Get('actions')
  async actions() {
    const rows = await this.prisma.auditLog.findMany({ distinct: ['action'], select: { action: true }, orderBy: { action: 'asc' } });
    return { data: rows.map((r) => r.action) };
  }
}
