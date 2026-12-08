import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Authenticated, RequirePermissions } from '../auth/guards';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { cleanText } from '../common/util';
import { ZodPipe } from '../common/validation';
import { CheckInsService } from './check-ins.service';

const CheckInSchema = z
  .object({
    participantId: z.string().uuid().optional(),
    code: z.string().trim().min(3).max(300).optional(),
    method: z.enum(['QR', 'MANUAL']),
    override: z.boolean().optional(),
    note: z.string().transform(cleanText).pipe(z.string().max(500)).optional(),
  })
  .refine((v) => v.participantId || v.code, { message: 'Provide a participant or a code', path: ['code'] });
const UndoSchema = z.preprocess((v) => v ?? {}, z.object({ note: z.string().transform(cleanText).pipe(z.string().max(500)).optional() }));
const LookupQuery = z.object({ code: z.string().trim().min(3).max(300) });

@ApiTags('admin: check-in')
@Controller('admin/check-ins')
@Authenticated(P.CHECKIN_PERFORM)
export class CheckInsController {
  constructor(private readonly checkIns: CheckInsService) {}

  /** Preview a scanned code before confirming the check-in. */
  @Get('lookup')
  async lookup(@Query(new ZodPipe(LookupQuery)) q: z.infer<typeof LookupQuery>) {
    return { data: await this.checkIns.lookup(q.code) };
  }

  @Get('recent')
  async recent() {
    return { data: await this.checkIns.recent() };
  }

  @Post()
  @HttpCode(200)
  async checkIn(@Body(new ZodPipe(CheckInSchema)) body: z.infer<typeof CheckInSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.checkIns.checkIn(body, u, c) };
  }

  @Post(':participantId/undo')
  @HttpCode(200)
  @RequirePermissions(P.CHECKIN_OVERRIDE)
  async undo(@Param('participantId', ParseUUIDPipe) id: string, @Body(new ZodPipe(UndoSchema)) body: z.infer<typeof UndoSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.checkIns.undo(id, u, c, body.note) };
  }
}
