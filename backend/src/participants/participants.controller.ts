import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Authenticated, RequireAnyPermission, RequirePermissions } from '../auth/guards';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { cleanText } from '../common/util';
import { ZodPipe } from '../common/validation';
import { AdminCreateParticipantSchema, AdminUpdateParticipantSchema } from '../registration/registration.schemas';
import { ParticipantListSchema } from './participant-query';
import { ParticipantsService } from './participants.service';

const CreateSchema = AdminCreateParticipantSchema;
const ArchiveSchema = z.preprocess((v) => v ?? {}, z.object({ reason: z.string().transform(cleanText).pipe(z.string().max(300)).optional() }));
const DuplicateSchema = z.object({ duplicateOfId: z.string().uuid() });
const BulkSchema = z
  .object({
    ids: z.array(z.string().uuid()).min(1).max(500),
    action: z.enum(['archive', 'restore', 'set_status', 'check_in']),
    status: z.enum(['REGISTERED', 'CANCELLED', 'DUPLICATE']).optional(),
  })
  .refine((v) => v.action !== 'set_status' || !!v.status, { path: ['status'], message: 'Choose a status' });

@ApiTags('admin: participants')
@Controller('admin/participants')
@Authenticated()
export class ParticipantsController {
  constructor(private readonly participants: ParticipantsService) {}

  /** Server-side paginated, sorted and filtered participant list. */
  @Get()
  @RequirePermissions(P.PARTICIPANTS_READ)
  async list(@Query(new ZodPipe(ParticipantListSchema)) q: z.infer<typeof ParticipantListSchema>, @CurrentUser() u: AuthUser) {
    return this.participants.list(q, u);
  }

  @Get(':id')
  @RequirePermissions(P.PARTICIPANTS_READ)
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return { data: await this.participants.get(id, u) };
  }

  /** Manual registration by an authorised administrator (works even when public registration is closed). */
  @Post()
  @RequirePermissions(P.PARTICIPANTS_CREATE)
  async create(@Body(new ZodPipe(CreateSchema)) body: z.infer<typeof CreateSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.participants.create(body, u, c) };
  }

  @Patch(':id')
  @RequirePermissions(P.PARTICIPANTS_UPDATE)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(AdminUpdateParticipantSchema)) body: z.infer<typeof AdminUpdateParticipantSchema>,
    @CurrentUser() u: AuthUser,
    @Client() c: ClientInfo,
  ) {
    return { data: await this.participants.update(id, body, u, c) };
  }

  /** Soft delete (archive). Records are retained for audit and can be restored. */
  @Delete(':id')
  @HttpCode(200)
  @RequirePermissions(P.PARTICIPANTS_DELETE)
  async archive(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(ArchiveSchema)) body: z.infer<typeof ArchiveSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    await this.participants.archive(id, u, c, body?.reason);
    return { data: { ok: true } };
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermissions(P.PARTICIPANTS_DELETE)
  async restore(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    await this.participants.restore(id, u, c);
    return { data: { ok: true } };
  }

  @Post(':id/mark-duplicate')
  @HttpCode(200)
  @RequirePermissions(P.PARTICIPANTS_UPDATE)
  async markDuplicate(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(DuplicateSchema)) body: z.infer<typeof DuplicateSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.participants.markDuplicate(id, body.duplicateOfId, u, c) };
  }

  /** Bulk actions; each action additionally checks its own permission in the service. */
  @Post('bulk')
  @HttpCode(200)
  @RequirePermissions(P.PARTICIPANTS_BULK)
  @RequireAnyPermission(P.PARTICIPANTS_DELETE, P.PARTICIPANTS_UPDATE, P.CHECKIN_PERFORM)
  async bulk(@Body(new ZodPipe(BulkSchema)) body: z.infer<typeof BulkSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.participants.bulk(body, u, c) };
  }
}
