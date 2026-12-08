import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { Authenticated, RequireAnyPermission, RequirePermissions } from '../auth/guards';
import { AuditService } from '../audit-logs/audit.service';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { ZodPipe } from '../common/validation';
import { PrismaService } from '../prisma/prisma.service';
import { EventService } from './event.service';
import { AgendaItemSchema, EventContentSchema, EventCoreSchema, RegistrationSettingsSchema, ReorderSchema } from './event.schemas';

function changedKeys(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  return Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}

@ApiTags('admin: event settings')
@Controller('admin/event-settings')
@Authenticated()
export class EventSettingsController {
  constructor(private readonly prisma: PrismaService, private readonly events: EventService, private readonly audit: AuditService) {}

  @Get()
  @RequireAnyPermission(P.EVENT_MANAGE, P.CONTENT_MANAGE, P.AGENDA_MANAGE)
  async get() {
    const event = await this.events.current();
    const { registrationSettings, ...core } = event;
    return {
      data: {
        event: core,
        registration: registrationSettings,
        registrationState: this.events.registrationState(registrationSettings),
      },
    };
  }

  @Patch()
  @RequirePermissions(P.EVENT_MANAGE)
  async updateCore(@Body(new ZodPipe(EventCoreSchema)) body: z.infer<typeof EventCoreSchema>, @CurrentUser() user: AuthUser, @Client() client: ClientInfo) {
    const event = await this.events.current();
    const updated = await this.prisma.event.update({ where: { id: event.id }, data: body });
    await this.audit.log({
      action: 'event.updated', actor: user, client, resourceType: 'event', resourceId: event.id,
      metadata: { fields: changedKeys(event as unknown as Record<string, unknown>, body as Record<string, unknown>) },
    });
    return { data: updated };
  }

  @Patch('registration')
  @RequirePermissions(P.EVENT_MANAGE)
  async updateRegistration(
    @Body(new ZodPipe(RegistrationSettingsSchema)) body: z.infer<typeof RegistrationSettingsSchema>,
    @CurrentUser() user: AuthUser,
    @Client() client: ClientInfo,
  ) {
    const event = await this.events.current();
    const before = event.registrationSettings;
    const updated = await this.prisma.registrationSettings.update({ where: { eventId: event.id }, data: body });
    await this.audit.log({
      action: 'event.registration_settings_updated', actor: user, client, resourceType: 'event', resourceId: event.id,
      metadata: {
        fields: changedKeys(before as unknown as Record<string, unknown>, body as Record<string, unknown>),
        registrationEnabled: updated.registrationEnabled,
      },
    });
    return { data: updated };
  }

  @Put('content')
  @RequirePermissions(P.CONTENT_MANAGE)
  async updateContent(@Body(new ZodPipe(EventContentSchema)) body: z.infer<typeof EventContentSchema>, @CurrentUser() user: AuthUser, @Client() client: ClientInfo) {
    const event = await this.events.current();
    const before = (event.content ?? {}) as Record<string, unknown>;
    const updated = await this.prisma.event.update({ where: { id: event.id }, data: { content: body as Prisma.InputJsonValue } });
    await this.audit.log({
      action: 'event.content_updated', actor: user, client, resourceType: 'event', resourceId: event.id,
      metadata: { sections: changedKeys(before, body as Record<string, unknown>) },
    });
    return { data: updated.content };
  }
}

@ApiTags('admin: agenda')
@Controller('admin/agenda')
@Authenticated(P.AGENDA_MANAGE)
export class AgendaAdminController {
  constructor(private readonly prisma: PrismaService, private readonly events: EventService, private readonly audit: AuditService) {}

  @Get()
  async list() {
    const event = await this.events.current();
    return { data: await this.prisma.agendaItem.findMany({ where: { eventId: event.id }, orderBy: [{ sortOrder: 'asc' }, { startTime: 'asc' }] }) };
  }

  @Post()
  async create(@Body(new ZodPipe(AgendaItemSchema)) body: z.infer<typeof AgendaItemSchema>, @CurrentUser() user: AuthUser, @Client() client: ClientInfo) {
    const event = await this.events.current();
    const max = await this.prisma.agendaItem.aggregate({ where: { eventId: event.id }, _max: { sortOrder: true } });
    const item = await this.prisma.agendaItem.create({ data: { ...body, eventId: event.id, sortOrder: (max._max.sortOrder ?? -1) + 1 } });
    await this.audit.log({ action: 'agenda.created', actor: user, client, resourceType: 'agenda_item', resourceId: item.id, metadata: { title: item.title } });
    return { data: item };
  }

  @Patch(':id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(AgendaItemSchema)) body: z.infer<typeof AgendaItemSchema>,
    @CurrentUser() user: AuthUser,
    @Client() client: ClientInfo,
  ) {
    const event = await this.events.current();
    const existing = await this.prisma.agendaItem.findFirst({ where: { id, eventId: event.id } });
    if (!existing) throw new NotFoundException();
    const item = await this.prisma.agendaItem.update({ where: { id }, data: body });
    await this.audit.log({ action: 'agenda.updated', actor: user, client, resourceType: 'agenda_item', resourceId: id, metadata: { title: item.title } });
    return { data: item };
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser, @Client() client: ClientInfo) {
    const event = await this.events.current();
    const existing = await this.prisma.agendaItem.findFirst({ where: { id, eventId: event.id } });
    if (!existing) throw new NotFoundException();
    await this.prisma.agendaItem.delete({ where: { id } });
    await this.audit.log({ action: 'agenda.deleted', actor: user, client, resourceType: 'agenda_item', resourceId: id, metadata: { title: existing.title } });
    return { data: { ok: true } };
  }

  @Post('reorder')
  @HttpCode(200)
  async reorder(@Body(new ZodPipe(ReorderSchema)) body: z.infer<typeof ReorderSchema>, @CurrentUser() user: AuthUser, @Client() client: ClientInfo) {
    const event = await this.events.current();
    await this.prisma.$transaction(
      body.ids.map((id, i) => this.prisma.agendaItem.updateMany({ where: { id, eventId: event.id }, data: { sortOrder: i } })),
    );
    await this.audit.log({ action: 'agenda.reordered', actor: user, client, resourceType: 'event', resourceId: event.id });
    return { data: { ok: true } };
  }
}
