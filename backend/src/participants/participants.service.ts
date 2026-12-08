import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, RegistrationStatus } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit-logs/audit.service';
import { EventService } from '../event/event.service';
import { RegistrationService } from '../registration/registration.service';
import { AdminUpdateParticipantSchema, ParticipantInput } from '../registration/registration.schemas';
import { PERMISSIONS as P } from '../common/permissions';
import type { AuthUser, ClientInfo } from '../common/request-context';
import { env } from '../common/env';
import { formatRegistrationNumber, randomToken } from '../common/util';
import {
  buildOrderBy,
  buildParticipantWhere,
  participantInclude,
  ParticipantListSchema,
  serializeParticipant,
} from './participant-query';
import { CheckInsService } from '../check-ins/check-ins.service';

type UpdateInput = z.infer<typeof AdminUpdateParticipantSchema>;

@Injectable()
export class ParticipantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventService,
    private readonly registration: RegistrationService,
    private readonly audit: AuditService,
    private readonly checkIns: CheckInsService,
  ) {}

  async list(q: z.infer<typeof ParticipantListSchema>, user: AuthUser) {
    const event = await this.events.current();
    const where = buildParticipantWhere(event.id, q);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.participant.count({ where }),
      this.prisma.participant.findMany({
        where,
        include: participantInclude,
        orderBy: buildOrderBy(q.sort, q.order),
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    const canView = user.permissions.has(P.PARTICIPANTS_VIEW_CONTACT);
    return {
      data: rows.map((r) => serializeParticipant(r, canView)),
      meta: { page: q.page, pageSize: q.pageSize, total, totalPages: Math.max(1, Math.ceil(total / q.pageSize)) },
    };
  }

  async get(id: string, user: AuthUser) {
    const event = await this.events.current();
    const p = await this.prisma.participant.findFirst({ where: { id, eventId: event.id }, include: participantInclude });
    if (!p) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Participant not found.' });
    const history = await this.prisma.checkIn.findMany({
      where: { participantId: id },
      orderBy: { createdAt: 'desc' },
      include: { performedBy: { select: { id: true, fullName: true } } },
    });
    const canView = user.permissions.has(P.PARTICIPANTS_VIEW_CONTACT);
    return {
      ...serializeParticipant(p, canView),
      // The badge link carries the participant's confirmation token: only for users allowed to see contact details.
      badgeUrl: canView ? `${env().PUBLIC_APP_URL.replace(/\/$/, '')}/registration/confirmation/${p.verificationToken}` : null,
      checkInHistory: history.map((h) => ({ id: h.id, action: h.action, method: h.method, note: h.note, createdAt: h.createdAt, performedBy: h.performedBy })),
    };
  }

  async create(input: ParticipantInput & { adminNotes?: string; allowDuplicate?: boolean }, user: AuthUser, client: ClientInfo) {
    const { allowDuplicate, ...rest } = input;
    if (allowDuplicate) {
      // Deliberate duplicate (resolved by an administrator): created without dedupe keys.
      const event = await this.events.current();
      const refs = await this.registration.resolveRefs(rest);
      const created = await this.prisma.$transaction(async (tx) => {
        const [{ registration_seq: seq }] = await tx.$queryRaw<{ registration_seq: number }[]>`
          UPDATE events SET registration_seq = registration_seq + 1 WHERE id = ${event.id}::uuid RETURNING registration_seq`;
        const p = await tx.participant.create({
          data: {
            eventId: event.id, registrationSeq: seq, registrationNumber: formatRegistrationNumber(event.registrationPrefix, seq),
            verificationToken: randomToken(24), ...refs, firstName: rest.firstName, middleName: rest.middleName ?? null, lastName: rest.lastName,
            designation: rest.designation, email: rest.email ?? null, phone: rest.phone, source: 'ADMIN', privacyAcceptedAt: new Date(),
            adminNotes: rest.adminNotes ?? null, createdById: user.id, updatedById: user.id,
          },
        });
        await this.audit.log({ action: 'participant.created_manual', actor: user, client, resourceType: 'participant', resourceId: p.id, metadata: { registrationNumber: p.registrationNumber, duplicateOverride: true } }, tx);
        return p;
      });
      return this.get(created.id, user);
    }
    const { participant } = await this.registration.register(rest, { source: 'ADMIN', actor: user, client });
    return this.get(participant.id, user);
  }

  async update(id: string, input: UpdateInput, user: AuthUser, client: ClientInfo) {
    const event = await this.events.current();
    const existing = await this.prisma.participant.findFirst({ where: { id, eventId: event.id, deletedAt: null } });
    if (!existing) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Participant not found or archived.' });

    // Users who cannot see contact details cannot change them either (they would be editing masked values).
    if (!user.permissions.has(P.PARTICIPANTS_VIEW_CONTACT) && (input.email !== undefined || input.phone !== undefined)) {
      throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You do not have permission to change contact details.' });
    }

    const refs = await this.registration.resolveRefs(input as Partial<ParticipantInput>, existing);
    const email = input.email !== undefined ? input.email : existing.email;
    const phone = input.phone ?? existing.phone;
    const contactChanged = email !== existing.email || phone !== existing.phone;
    const keys = contactChanged && existing.status !== 'DUPLICATE'
      ? this.registration.dedupeKeys(event.registrationSettings, email, phone)
      : { emailDedupeKey: existing.emailDedupeKey, phoneDedupeKey: existing.phoneDedupeKey };

    const data: Prisma.ParticipantUncheckedUpdateInput = {
      ...refs,
      firstName: input.firstName ?? undefined,
      middleName: input.middleName === undefined ? undefined : input.middleName,
      lastName: input.lastName ?? undefined,
      designation: input.designation ?? undefined,
      email,
      phone,
      ...keys,
      status: input.status ?? undefined,
      adminNotes: input.adminNotes === undefined ? undefined : input.adminNotes,
      updatedById: user.id,
    };
    if (input.status && input.status !== 'DUPLICATE' && existing.status === 'DUPLICATE') data.duplicateOfId = null;

    const changed = Object.entries(data)
      .filter(([k, v]) => v !== undefined && k !== 'updatedById' && !k.endsWith('DedupeKey') && JSON.stringify((existing as Record<string, unknown>)[k]) !== JSON.stringify(v))
      .map(([k]) => k);

    try {
      await this.prisma.participant.update({ where: { id }, data });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException({ code: 'DUPLICATE_REGISTRATION', message: 'Another active registration already uses this email address or phone number.' });
      }
      throw e;
    }
    await this.audit.log({ action: 'participant.updated', actor: user, client, resourceType: 'participant', resourceId: id, metadata: { registrationNumber: existing.registrationNumber, fields: changed } });
    return this.get(id, user);
  }

  async archive(id: string, user: AuthUser, client: ClientInfo, reason?: string) {
    const event = await this.events.current();
    const res = await this.prisma.participant.updateMany({
      where: { id, eventId: event.id, deletedAt: null },
      data: { deletedAt: new Date(), deletedById: user.id, updatedById: user.id },
    });
    if (res.count === 0) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Participant not found or already archived.' });
    await this.audit.log({ action: 'participant.archived', actor: user, client, resourceType: 'participant', resourceId: id, metadata: { reason } });
  }

  async restore(id: string, user: AuthUser, client: ClientInfo) {
    const event = await this.events.current();
    try {
      const res = await this.prisma.participant.updateMany({
        where: { id, eventId: event.id, deletedAt: { not: null } },
        data: { deletedAt: null, deletedById: null, updatedById: user.id },
      });
      if (res.count === 0) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Archived participant not found.' });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException({ code: 'DUPLICATE_REGISTRATION', message: 'Cannot restore: an active registration already uses the same email or phone number.' });
      }
      throw e;
    }
    await this.audit.log({ action: 'participant.restored', actor: user, client, resourceType: 'participant', resourceId: id });
  }

  async markDuplicate(id: string, duplicateOfId: string, user: AuthUser, client: ClientInfo) {
    if (id === duplicateOfId) throw new BadRequestException({ code: 'INVALID', message: 'A record cannot be a duplicate of itself.' });
    const event = await this.events.current();
    const [dup, primary] = await Promise.all([
      this.prisma.participant.findFirst({ where: { id, eventId: event.id } }),
      this.prisma.participant.findFirst({ where: { id: duplicateOfId, eventId: event.id, deletedAt: null } }),
    ]);
    if (!dup || !primary) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Participant not found.' });
    await this.prisma.participant.update({
      where: { id },
      data: { status: 'DUPLICATE', duplicateOfId, emailDedupeKey: null, phoneDedupeKey: null, updatedById: user.id },
    });
    await this.audit.log({
      action: 'participant.marked_duplicate', actor: user, client, resourceType: 'participant', resourceId: id,
      metadata: { registrationNumber: dup.registrationNumber, duplicateOf: primary.registrationNumber },
    });
    return this.get(id, user);
  }

  async bulk(
    body: { ids: string[]; action: 'archive' | 'restore' | 'set_status' | 'check_in'; status?: RegistrationStatus },
    user: AuthUser,
    client: ClientInfo,
  ) {
    const need =
      body.action === 'archive' || body.action === 'restore' ? P.PARTICIPANTS_DELETE
      : body.action === 'set_status' ? P.PARTICIPANTS_UPDATE
      : P.CHECKIN_PERFORM;
    if (!user.permissions.has(need)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You do not have permission for this bulk action.' });

    const results = { succeeded: 0, failed: [] as { id: string; reason: string }[] };
    for (const id of body.ids) {
      try {
        if (body.action === 'archive') await this.archive(id, user, client, 'bulk');
        else if (body.action === 'restore') await this.restore(id, user, client);
        else if (body.action === 'check_in') await this.checkIns.checkIn({ participantId: id, method: 'MANUAL' }, user, client);
        else {
          if (!body.status) throw new BadRequestException('status is required');
          await this.update(id, { status: body.status }, user, client);
        }
        results.succeeded++;
      } catch (e) {
        const resp = (e as { response?: { message?: string } }).response;
        results.failed.push({ id, reason: resp?.message ?? (e as Error).message });
      }
    }
    await this.audit.log({
      action: 'participant.bulk_action', actor: user, client, resourceType: 'participant',
      metadata: { action: body.action, status: body.status, requested: body.ids.length, succeeded: results.succeeded, failed: results.failed.length },
    });
    return results;
  }
}
