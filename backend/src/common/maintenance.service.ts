import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from '../auth/session.service';

/** Periodic housekeeping: purge stale sessions and used/expired password-reset tokens. */
@Injectable()
export class MaintenanceService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MaintenanceService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService, private readonly sessions: SessionService) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.run(), 60 * 60_000);
    this.timer.unref();
    void this.run();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async run() {
    try {
      const sessions = await this.sessions.purge();
      const tokens = await this.prisma.passwordResetToken.deleteMany({
        where: { OR: [{ expiresAt: { lt: new Date(Date.now() - 24 * 3600_000) } }, { usedAt: { lt: new Date(Date.now() - 24 * 3600_000) } }] },
      });
      if (sessions || tokens.count) this.logger.log(`Purged ${sessions} sessions and ${tokens.count} reset tokens`);
    } catch (e) {
      this.logger.warn(`Maintenance failed: ${(e as Error).message}`);
    }
  }
}
