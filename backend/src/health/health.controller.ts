import { Controller, Get, Req, ServiceUnavailableException } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../prisma/prisma.service';
import { MaterialsService } from '../event-materials/materials.service';

/** Liveness/readiness for Docker health checks and uptime monitors. Reveals no configuration. */
@ApiTags('health')
@Controller('health')
@SkipThrottle()
export class HealthController {
  constructor(private readonly prisma: PrismaService, private readonly materials: MaterialsService) {}

  /** TEMPORARY (2026-12-09): shows the caller's own forwarding headers to calibrate TRUST_PROXY. Remove after use. */
  @Get('proxy-chain')
  proxyChain(@Req() req: Request) {
    const h = req.headers;
    return {
      xForwardedFor: h['x-forwarded-for'] ?? null,
      xRealIp: h['x-real-ip'] ?? null,
      xVercelForwardedFor: h['x-vercel-forwarded-for'] ?? null,
      cfConnectingIp: h['cf-connecting-ip'] ?? null,
      trueClientIp: h['true-client-ip'] ?? null,
      socket: req.socket.remoteAddress ?? null,
      resolvedIp: req.ip,
    };
  }

  @Get()
  async check() {
    const checks: Record<string, 'ok' | 'fail'> = { database: 'ok', storage: 'ok' };
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      checks.database = 'fail';
    }
    if (!(await this.materials.storageHealthy())) checks.storage = 'fail';
    const ok = Object.values(checks).every((v) => v === 'ok');
    if (!ok) throw new ServiceUnavailableException({ code: 'UNHEALTHY', message: 'Service unhealthy', checks });
    return { status: 'ok', checks, time: new Date().toISOString() };
  }
}
