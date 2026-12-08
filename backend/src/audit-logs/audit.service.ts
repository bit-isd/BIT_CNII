import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser, ClientInfo } from '../common/request-context';

export interface AuditEntry {
  action: string;
  actor?: Pick<AuthUser, 'id' | 'email'> | null;
  actorEmail?: string | null;
  resourceType?: string;
  resourceId?: string | null;
  success?: boolean;
  client?: ClientInfo;
  metadata?: Record<string, unknown>;
}

/** Writes append-only audit records. Failures are logged but never break the user's operation. */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    const db = tx ?? this.prisma;
    try {
      await db.auditLog.create({
        data: {
          action: entry.action,
          userId: entry.actor?.id ?? null,
          actorEmail: entry.actor?.email ?? entry.actorEmail ?? null,
          resourceType: entry.resourceType ?? null,
          resourceId: entry.resourceId ?? null,
          success: entry.success ?? true,
          ipAddress: entry.client?.ip ?? null,
          userAgent: entry.client?.userAgent ?? null,
          metadata: (entry.metadata as Prisma.InputJsonValue) ?? undefined,
        },
      });
    } catch (e) {
      if (tx) throw e; // inside a transaction the caller must know
      this.logger.error(`Failed to write audit log ${entry.action}: ${(e as Error).message}`);
    }
  }
}
