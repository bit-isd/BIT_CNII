import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Authenticated } from '../auth/guards';
import { PERMISSIONS as P } from '../common/permissions';
import { ZodPipe } from '../common/validation';
import { AnalyticsService } from './analytics.service';

const ymd = z.preprocess((v) => (v === '' ? undefined : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional());
const RangeSchema = z
  .object({ from: ymd, to: ymd })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { path: ['to'], message: '"To" must be on or after "From"' });

@ApiTags('admin: dashboard & analytics')
@Controller('admin')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get('dashboard')
  @Authenticated(P.DASHBOARD_VIEW)
  async dashboard(@Query(new ZodPipe(RangeSchema)) r: z.infer<typeof RangeSchema>) {
    return { data: await this.analytics.dashboard(r) };
  }

  @Get('analytics')
  @Authenticated(P.ANALYTICS_VIEW)
  async analyticsBreakdowns(@Query(new ZodPipe(RangeSchema)) r: z.infer<typeof RangeSchema>) {
    return { data: await this.analytics.breakdowns(r) };
  }
}
