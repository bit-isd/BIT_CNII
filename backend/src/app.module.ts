import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.service';
import { MailModule } from './common/mail.service';
import { AllExceptionsFilter } from './common/http-exception.filter';
import { OriginCheckMiddleware } from './common/origin-check.middleware';
import { env } from './common/env';
import { AuditService } from './audit-logs/audit.service';
import { AuditLogsController } from './audit-logs/audit-logs.controller';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { SessionService } from './auth/session.service';
import { AuthGuard, PermissionsGuard } from './auth/guards';
import { EventService } from './event/event.service';
import { AgendaAdminController, EventSettingsController } from './event/event-admin.controller';
import { CategoriesService } from './categories/categories.service';
import { CategoriesController } from './categories/categories.controller';
import { RegistrationService } from './registration/registration.service';
import { PublicController } from './public/public.controller';
import { ParticipantsService } from './participants/participants.service';
import { ParticipantsController } from './participants/participants.controller';
import { CheckInsService } from './check-ins/check-ins.service';
import { CheckInsController } from './check-ins/check-ins.controller';
import { AnalyticsService } from './analytics/analytics.service';
import { AnalyticsController } from './analytics/analytics.controller';
import { MaterialsService } from './event-materials/materials.service';
import { createFileStore, FILE_STORE } from './event-materials/file-store';
import { AdminMaterialsController, PublicMaterialsController } from './event-materials/materials.controller';
import { ExportsService } from './exports/exports.service';
import { ExportsController } from './exports/exports.controller';
import { UsersService } from './users/users.service';
import { UsersController } from './users/users.controller';
import { RolesController } from './roles/roles.controller';
import { SystemController } from './system/system.controller';
import { HealthController } from './health/health.controller';
import { MaintenanceService } from './common/maintenance.service';

@Module({
  imports: [
    PrismaModule,
    MailModule,
    // Global default: 300 requests / minute / IP. Sensitive endpoints set stricter @Throttle limits.
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: env().NODE_ENV === 'test' ? 10_000 : 300 }], skipIf: () => env().NODE_ENV === 'test' && process.env.ENABLE_THROTTLE_IN_TEST !== 'true' }),
  ],
  controllers: [
    HealthController,
    PublicController,
    PublicMaterialsController,
    AuthController,
    AnalyticsController,
    ParticipantsController,
    CheckInsController,
    ExportsController,
    CategoriesController,
    EventSettingsController,
    AgendaAdminController,
    AdminMaterialsController,
    UsersController,
    RolesController,
    AuditLogsController,
    SystemController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    AuditService,
    SessionService,
    AuthService,
    AuthGuard,
    PermissionsGuard,
    EventService,
    CategoriesService,
    RegistrationService,
    ParticipantsService,
    CheckInsService,
    AnalyticsService,
    MaterialsService,
    { provide: FILE_STORE, useFactory: () => createFileStore() },
    ExportsService,
    UsersService,
    MaintenanceService,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(OriginCheckMiddleware).forRoutes('{*path}');
  }
}
