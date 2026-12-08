import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { env } from '../common/env';
import { PrismaService } from '../prisma/prisma.service';

/** Liveness/readiness for Docker health checks and uptime monitors. Reveals no configuration. */
@ApiTags('health')
@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    const checks: Record<string, 'ok' | 'fail'> = { database: 'ok', storage: 'ok' };
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      checks.database = 'fail';
    }
    try {
      await fs.access(path.resolve(env().UPLOAD_DIR), fs.constants.W_OK);
    } catch {
      checks.storage = 'fail';
    }
    const ok = Object.values(checks).every((v) => v === 'ok');
    if (!ok) throw new ServiceUnavailableException({ code: 'UNHEALTHY', message: 'Service unhealthy', checks });
    return { status: 'ok', checks, time: new Date().toISOString() };
  }
}
