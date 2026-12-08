import { Body, Controller, Get, HttpCode, Post, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { Authenticated } from '../auth/guards';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { ZodPipe } from '../common/validation';
import { contentDisposition } from '../event-materials/file-validation';
import { ParticipantFilterSchema } from '../participants/participant-query';
import { ExportsService } from './exports.service';

const ExportQuery = ParticipantFilterSchema.extend({
  format: z.enum(['csv', 'xlsx', 'pdf']),
  report: z.enum(['participants', 'checkins']).default('participants'),
});

/**
 * Exports cover the complete filtered dataset (not just the visible page). Pass `ids` to export a selection.
 * Requires both exports.run and participants.read; contact details are masked without participants.view_contact.
 */
@ApiTags('admin: exports')
@Controller('admin/exports')
@Authenticated(P.EXPORTS_RUN, P.PARTICIPANTS_READ)
export class ExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Get('participants')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async participants(
    @Query(new ZodPipe(ExportQuery)) q: z.infer<typeof ExportQuery>,
    @CurrentUser() u: AuthUser,
    @Client() c: ClientInfo,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(q, u, c, res);
  }

  /** Same as GET, with filters in the JSON body (used for large selections of ids). */
  @Post('participants')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async participantsPost(
    @Body(new ZodPipe(ExportQuery)) q: z.infer<typeof ExportQuery>,
    @CurrentUser() u: AuthUser,
    @Client() c: ClientInfo,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(q, u, c, res);
  }

  private async send(q: z.infer<typeof ExportQuery>, u: AuthUser, c: ClientInfo, res: Response) {
    const { format, report, ...filter } = q;
    const file = await this.exports.export(report, format, filter, u, c);
    res.setHeader('Content-Type', file.mime);
    res.setHeader('Content-Disposition', contentDisposition(file.filename));
    res.setHeader('Cache-Control', 'no-store');
    return new StreamableFile(file.body);
  }
}
