import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { Authenticated } from '../auth/guards';
import { AuditService } from '../audit-logs/audit.service';
import { env } from '../common/env';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { ZodPipe } from '../common/validation';
import { ALLOWED_TYPES } from '../event-materials/file-validation';
import { PrismaService } from '../prisma/prisma.service';

const SettingsSchema = z.object({
  'uploads.maxSizeMb': z.number().positive().max(200).optional(),
  'uploads.allowedExtensions': z.array(z.enum(Object.keys(ALLOWED_TYPES) as [string, ...string[]])).min(1).optional(),
});

@ApiTags('admin: system settings')
@Controller('admin/system-settings')
@Authenticated(P.SYSTEM_SETTINGS)
export class SystemController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  async get() {
    const rows = await this.prisma.systemSetting.findMany();
    return {
      data: {
        settings: Object.fromEntries(rows.map((r) => [r.key, r.value])),
        limits: { uploadHardCapMb: env().UPLOAD_MAX_MB, supportedExtensions: Object.keys(ALLOWED_TYPES), sessionIdleMinutes: env().SESSION_IDLE_MINUTES },
      },
    };
  }

  @Patch()
  async update(@Body(new ZodPipe(SettingsSchema)) body: z.infer<typeof SettingsSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    for (const [key, value] of Object.entries(body)) {
      if (value === undefined) continue;
      await this.prisma.systemSetting.upsert({
        where: { key },
        update: { value: value as Prisma.InputJsonValue, updatedById: u.id },
        create: { key, value: value as Prisma.InputJsonValue, updatedById: u.id },
      });
    }
    await this.audit.log({ action: 'system.settings_updated', actor: u, client: c, resourceType: 'system_settings', metadata: body });
    return this.get();
  }
}
