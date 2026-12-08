import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit-logs/audit.service';
import { EventService } from '../event/event.service';
import { PERMISSIONS as P } from '../common/permissions';
import type { AuthUser, ClientInfo } from '../common/request-context';
import { displayTitle, fullName } from '../common/util';

export interface CheckInRequest {
  participantId?: string;
  code?: string; // QR payload (verification URL or token) or a registration number
  method: 'QR' | 'MANUAL';
  override?: boolean;
  note?: string;
}

const summaryInclude = {
  title: { select: { label: true, requiresDetail: true } },
  sector: { select: { label: true } },
  lga: { select: { label: true } },
  checkedInBy: { select: { fullName: true } },
} satisfies Prisma.ParticipantInclude;

type SummaryRow = Prisma.ParticipantGetPayload<{ include: typeof summaryInclude }>;

/** Extracts a token or registration number from whatever the scanner/keyboard produced. */
export function parseCode(raw: string): { token?: string; registrationNumber?: string } {
  const s = raw.trim();
  const url = s.match(/\/verify\/([A-Za-z0-9_-]{20,64})/);
  if (url) return { token: url[1] };
  if (/^[A-Za-z0-9]{2,20}-\d{6}$/.test(s)) return { registrationNumber: s.toUpperCase() };
  if (/^[A-Za-z0-9_-]{20,64}$/.test(s)) return { token: s };
  return {};
}

@Injectable()
export class CheckInsService {
  constructor(private readonly prisma: PrismaService, private readonly events: EventService, private readonly audit: AuditService) {}

  summary(p: SummaryRow) {
    return {
      id: p.id,
      registrationNumber: p.registrationNumber,
      fullName: [displayTitle(p), fullName(p)].filter(Boolean).join(' '),
      designation: p.designation,
      organisationName: p.organisationName,
      sector: p.sector.label,
      lga: p.lga.label,
      status: p.status,
      checkedIn: p.checkedIn,
      checkedInAt: p.checkedInAt,
      checkedInBy: p.checkedInBy?.fullName ?? null,
      archived: p.deletedAt !== null,
    };
  }

  async find(req: { participantId?: string; code?: string }) {
    const event = await this.events.current();
    let where: Prisma.ParticipantWhereInput | null = null;
    if (req.participantId) where = { id: req.participantId };
    else if (req.code) {
      const c = parseCode(req.code);
      if (c.token) where = { verificationToken: c.token };
      else if (c.registrationNumber) where = { registrationNumber: c.registrationNumber };
    }
    if (!where) throw new NotFoundException({ code: 'INVALID_CODE', message: 'This code is not a valid registration QR code or number.' });
    const p = await this.prisma.participant.findFirst({ where: { ...where, eventId: event.id }, include: summaryInclude });
    if (!p) throw new NotFoundException({ code: 'NOT_FOUND', message: 'No registration found for this code.' });
    return p;
  }

  async lookup(code: string) {
    return this.summary(await this.find({ code }));
  }

  async checkIn(req: CheckInRequest, user: AuthUser, client: ClientInfo) {
    const p = await this.find(req);
    if (p.deletedAt) throw new ConflictException({ code: 'ARCHIVED', message: 'This registration has been archived.', participant: this.summary(p) });
    const canOverride = user.permissions.has(P.CHECKIN_OVERRIDE);
    if (req.override && !canOverride) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'You do not have permission to override check-ins.' });

    if (p.status !== 'REGISTERED' && !req.override) {
      throw new ConflictException({
        code: 'NOT_ELIGIBLE',
        message: `This registration is marked ${p.status.toLowerCase()} and cannot be checked in without an override.`,
        participant: this.summary(p),
      });
    }

    const now = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      // Conditional update: only one concurrent scan can flip checked_in from false to true.
      const flipped = await tx.participant.updateMany({
        where: { id: p.id, checkedIn: false },
        data: { checkedIn: true, checkedInAt: now, checkedInById: user.id },
      });
      if (flipped.count === 0) {
        if (!req.override) return null;
        await tx.participant.update({ where: { id: p.id }, data: { checkedInAt: now, checkedInById: user.id } });
      }
      const action = flipped.count === 0 || p.status !== 'REGISTERED' ? 'OVERRIDE_CHECK_IN' : 'CHECK_IN';
      await tx.checkIn.create({ data: { participantId: p.id, action, method: req.method, performedById: user.id, note: req.note ?? null } });
      await this.audit.log(
        { action: action === 'CHECK_IN' ? 'checkin.checked_in' : 'checkin.override', actor: user, client, resourceType: 'participant', resourceId: p.id, metadata: { registrationNumber: p.registrationNumber, method: req.method } },
        tx,
      );
      return action;
    });

    if (result === null) {
      const fresh = await this.find({ participantId: p.id });
      throw new ConflictException({
        code: 'ALREADY_CHECKED_IN',
        message: `Already checked in${fresh.checkedInAt ? ' at ' + fresh.checkedInAt.toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' }) : ''}${fresh.checkedInBy ? ' by ' + fresh.checkedInBy.fullName : ''}.`,
        participant: this.summary(fresh),
        canOverride,
      });
    }
    return { action: result, participant: this.summary(await this.find({ participantId: p.id })) };
  }

  async undo(participantId: string, user: AuthUser, client: ClientInfo, note?: string) {
    const p = await this.find({ participantId });
    if (!p.checkedIn) throw new ConflictException({ code: 'NOT_CHECKED_IN', message: 'This participant is not checked in.' });
    await this.prisma.$transaction(async (tx) => {
      await tx.participant.update({ where: { id: p.id }, data: { checkedIn: false, checkedInAt: null, checkedInById: null } });
      await tx.checkIn.create({ data: { participantId: p.id, action: 'UNDO', method: 'MANUAL', performedById: user.id, note: note ?? null } });
      await this.audit.log({ action: 'checkin.undone', actor: user, client, resourceType: 'participant', resourceId: p.id, metadata: { registrationNumber: p.registrationNumber } }, tx);
    });
    return { participant: this.summary(await this.find({ participantId: p.id })) };
  }

  async recent(limit = 20) {
    const event = await this.events.current();
    const rows = await this.prisma.checkIn.findMany({
      where: { participant: { eventId: event.id } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        performedBy: { select: { fullName: true } },
        participant: { select: { id: true, registrationNumber: true, firstName: true, middleName: true, lastName: true, organisationName: true } },
      },
    });
    const [checkedIn, total] = await Promise.all([
      this.prisma.participant.count({ where: { eventId: event.id, deletedAt: null, status: 'REGISTERED', checkedIn: true } }),
      this.prisma.participant.count({ where: { eventId: event.id, deletedAt: null, status: 'REGISTERED' } }),
    ]);
    return {
      stats: { checkedIn, total, pending: total - checkedIn },
      recent: rows.map((r) => ({
        id: r.id,
        action: r.action,
        method: r.method,
        createdAt: r.createdAt,
        performedBy: r.performedBy?.fullName ?? null,
        participant: { id: r.participant.id, registrationNumber: r.participant.registrationNumber, fullName: fullName(r.participant), organisationName: r.participant.organisationName },
      })),
    };
  }
}
