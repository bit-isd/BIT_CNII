import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma, RegistrationSettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit-logs/audit.service';
import { CategoriesService } from '../categories/categories.service';
import { EventService } from '../event/event.service';
import type { AuthUser, ClientInfo } from '../common/request-context';
import { formatRegistrationNumber, fullName, randomToken } from '../common/util';
import type { ParticipantInput } from './registration.schemas';
import { env } from '../common/env';
import { MailService } from '../common/mail.service';

const REPLAY_WINDOW_MS = 15 * 60_000;

export interface ResolvedRefs {
  titleId: string | null;
  titleOther: string | null;
  sectorId: string;
  sectorOther: string | null;
  organisationId: string | null;
  organisationName: string;
  lgaId: string;
}

@Injectable()
export class RegistrationService {
  private readonly logger = new Logger(RegistrationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventService,
    private readonly categories: CategoriesService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  /**
   * Validate dropdown references against the live configuration. Inactive options are rejected for new
   * selections but tolerated when they are unchanged on an existing record (history is preserved).
   */
  async resolveRefs(input: Partial<ParticipantInput>, existing?: Partial<ResolvedRefs>): Promise<ResolvedRefs> {
    const titleId = input.titleId !== undefined ? input.titleId ?? null : existing?.titleId ?? null;
    const sectorId = input.sectorId ?? existing?.sectorId;
    const lgaId = input.lgaId ?? existing?.lgaId;
    const organisationId = input.organisationId !== undefined ? input.organisationId ?? null : existing?.organisationId ?? null;
    if (!sectorId) throw this.fieldError('sectorId', 'Select your stakeholder sector');
    if (!lgaId) throw this.fieldError('lgaId', 'Select an LGA (or "Not Applicable")');

    let titleOther: string | null = null;
    if (titleId) {
      const t = await this.categories.requireOption(titleId, 'TITLE', 'titleId', existing?.titleId);
      if (t.requiresDetail) {
        titleOther = input.titleOther ?? (titleId === existing?.titleId ? existing?.titleOther ?? null : null);
        if (!titleOther) throw this.fieldError('titleOther', 'Please specify your title');
      }
    }

    const sector = await this.categories.requireOption(sectorId, 'SECTOR', 'sectorId', existing?.sectorId);
    let sectorOther: string | null = null;
    if (sector.requiresDetail) {
      sectorOther = input.sectorOther ?? (sectorId === existing?.sectorId ? existing?.sectorOther ?? null : null);
      if (!sectorOther) throw this.fieldError('sectorOther', 'Please specify your sector');
    }

    await this.categories.requireOption(lgaId, 'LGA', 'lgaId', existing?.lgaId);

    let organisationName = input.organisationName ?? null;
    if (organisationId) {
      const org = await this.categories.requireOption(organisationId, 'ORGANISATION', 'organisationId', existing?.organisationId);
      // When an option is picked, the snapshot follows the option label unless it is unchanged from the record.
      organisationName = organisationId === existing?.organisationId && !input.organisationName ? existing?.organisationName ?? org.label : org.label;
    } else if (!organisationName) {
      organisationName = input.organisationId === null ? null : existing?.organisationName ?? null;
    }
    if (!organisationName) throw this.fieldError('organisationName', 'Enter your organisation, ministry, agency or institution');

    return { titleId, titleOther, sectorId, sectorOther, organisationId, organisationName, lgaId };
  }

  dedupeKeys(settings: RegistrationSettings, email: string | null | undefined, phone: string) {
    return {
      emailDedupeKey: settings.dedupeByEmail && email ? email : null,
      phoneDedupeKey: settings.dedupeByPhone ? phone : null,
    };
  }

  /**
   * Register a participant. The registration number comes from an atomic per-event counter
   * (UPDATE ... RETURNING row lock) inside the same transaction as the insert, so numbers are
   * unique and gap-free under concurrent submissions. Duplicates are enforced by partial unique indexes.
   */
  async register(
    input: ParticipantInput & { adminNotes?: string },
    opts: { source: 'PUBLIC' | 'ADMIN'; actor?: AuthUser; client: ClientInfo },
  ) {
    const event = await this.events.current();
    const settings = event.registrationSettings;
    if (opts.source === 'PUBLIC') {
      const state = this.events.registrationState(settings);
      if (state !== 'OPEN') {
        throw new ForbiddenException({ code: 'REGISTRATION_CLOSED', message: this.events.registrationMessage(settings, state) });
      }
    }

    const refs = await this.resolveRefs(input);
    const keys = this.dedupeKeys(settings, input.email, input.phone);

    const replay = await this.findDuplicate(event.id, keys);
    if (replay) {
      // Idempotent replay of an accidental double submission (same person, same details, moments apart).
      const sameSubmission =
        opts.source === 'PUBLIC' &&
        replay.firstName.toLowerCase() === input.firstName.toLowerCase() &&
        replay.lastName.toLowerCase() === input.lastName.toLowerCase() &&
        replay.phone === input.phone &&
        Date.now() - replay.createdAt.getTime() < REPLAY_WINDOW_MS;
      if (sameSubmission) return { participant: replay, replayed: true };
      throw this.duplicateError(replay, keys, opts.source === 'ADMIN');
    }

    try {
      const participant = await this.prisma.$transaction(async (tx) => {
        const [{ registration_seq: seq }] = await tx.$queryRaw<{ registration_seq: number }[]>`
          UPDATE events SET registration_seq = registration_seq + 1 WHERE id = ${event.id}::uuid RETURNING registration_seq`;
        const created = await tx.participant.create({
          data: {
            eventId: event.id,
            registrationSeq: seq,
            registrationNumber: formatRegistrationNumber(event.registrationPrefix, seq),
            verificationToken: randomToken(24),
            ...refs,
            firstName: input.firstName,
            middleName: input.middleName ?? null,
            lastName: input.lastName,
            designation: input.designation,
            email: input.email ?? null,
            phone: input.phone,
            ...keys,
            source: opts.source,
            privacyAcceptedAt: new Date(),
            adminNotes: input.adminNotes ?? null,
            createdById: opts.actor?.id ?? null,
            updatedById: opts.actor?.id ?? null,
          },
        });
        await this.audit.log(
          {
            action: opts.source === 'ADMIN' ? 'participant.created_manual' : 'participant.registered',
            actor: opts.actor ?? null,
            client: opts.client,
            resourceType: 'participant',
            resourceId: created.id,
            metadata: { registrationNumber: created.registrationNumber },
          },
          tx,
        );
        return created;
      });
      // Best effort and in the background: a mail problem must never fail or slow down a registration.
      if (participant.email && this.mail.enabled) {
        this.sendConfirmationEmail(participant, event).catch((err: Error) => this.logger.warn(`Confirmation email for ${participant.registrationNumber} failed: ${err.message}`));
      }
      return { participant, replayed: false };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const dup = await this.findDuplicate(event.id, keys);
        throw this.duplicateError(dup, keys, opts.source === 'ADMIN');
      }
      throw e;
    }
  }

  async findDuplicate(eventId: string, keys: { emailDedupeKey: string | null; phoneDedupeKey: string | null }) {
    const or: Prisma.ParticipantWhereInput[] = [];
    if (keys.emailDedupeKey) or.push({ emailDedupeKey: keys.emailDedupeKey });
    if (keys.phoneDedupeKey) or.push({ phoneDedupeKey: keys.phoneDedupeKey });
    if (or.length === 0) return null;
    return this.prisma.participant.findFirst({ where: { eventId, deletedAt: null, OR: or } });
  }

  private async sendConfirmationEmail(
    p: { email: string | null; firstName: string; middleName: string | null; lastName: string; registrationNumber: string; verificationToken: string },
    event: { title: string; startsAt: Date; arrivalAt: Date; venueName: string; venueAddress: string; hostStatement: string },
  ) {
    const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString('en-GB', { timeZone: 'Africa/Lagos', ...o });
    const link = `${env().PUBLIC_APP_URL.replace(/\/$/, '')}/registration/confirmation/${p.verificationToken}`;
    const text = [
      `Dear ${fullName(p)},`,
      '',
      `Your registration for the ${event.title} is confirmed.`,
      '',
      `Registration number: ${p.registrationNumber}`,
      `Date: ${fmt(event.startsAt, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`,
      `Time: ${fmt(event.startsAt, { hour: '2-digit', minute: '2-digit' })} WAT (arrival from ${fmt(event.arrivalAt, { hour: '2-digit', minute: '2-digit' })})`,
      `Venue: ${event.venueName}, ${event.venueAddress}`,
      '',
      'Your digital badge (with QR code for check-in) is available here — please bring it on your phone or printed:',
      link,
      '',
      event.hostStatement,
    ].join('\n');
    await this.mail.send(p.email!, `Registration confirmed: ${p.registrationNumber}`, text);
  }

  private duplicateError(
    dup: { emailDedupeKey: string | null; phoneDedupeKey: string | null; id: string } | null,
    keys: { emailDedupeKey: string | null; phoneDedupeKey: string | null },
    includeId: boolean,
  ) {
    const byEmail = !!dup && !!keys.emailDedupeKey && dup.emailDedupeKey === keys.emailDedupeKey;
    const field = byEmail ? 'email' : 'phone';
    return new ConflictException({
      code: 'DUPLICATE_REGISTRATION',
      message:
        `A registration already exists with this ${byEmail ? 'email address' : 'phone number'}. ` +
        'If you registered earlier, use "Find my registration" to retrieve your badge.',
      fields: { [field]: `Already registered with this ${byEmail ? 'email' : 'phone number'}` },
      ...(includeId && dup ? { duplicateId: dup.id } : {}),
    });
  }

  private fieldError(field: string, message: string) {
    return new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Some fields are invalid.', fields: { [field]: message } });
  }

  // ───────── Public read models ─────────

  async byToken(token: string) {
    if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Registration not found.' });
    const p = await this.prisma.participant.findUnique({
      where: { verificationToken: token },
      include: { title: true, event: true },
    });
    if (!p || p.deletedAt) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Registration not found.' });
    return p;
  }

  /** Confirmation page payload for the participant who holds the token (shows only what is on the badge). */
  async confirmation(token: string) {
    const p = await this.byToken(token);
    const settings = await this.prisma.registrationSettings.findUnique({ where: { eventId: p.eventId } });
    const materials = await this.prisma.eventMaterial.findMany({
      where: { eventId: p.eventId, isPublished: true, showOnConfirmation: true, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: { id: true, title: true, description: true, category: true, extension: true, sizeBytes: true },
    });
    const title = p.title ? (p.title.requiresDetail ? p.titleOther : p.title.label) : null;
    return {
      registrationNumber: p.registrationNumber,
      token: p.verificationToken,
      title,
      fullName: fullName(p),
      status: p.status,
      registeredAt: p.createdAt,
      confirmationMessage: settings?.confirmationMessage ?? null,
      event: {
        title: p.event.title,
        shortTitle: p.event.shortTitle,
        theme: p.event.theme,
        hostStatement: p.event.hostStatement,
        venueName: p.event.venueName,
        venueAddress: p.event.venueAddress,
        venueMapUrl: p.event.venueMapUrl,
        arrivalAt: p.event.arrivalAt,
        startsAt: p.event.startsAt,
        endsAt: p.event.endsAt,
        timezone: p.event.timezone,
        contactName: p.event.contactName,
        contactEmail: p.event.contactEmail,
        contactPhone: p.event.contactPhone,
      },
      materials,
    };
  }

  /** Public verification (QR scan): the minimum needed to confirm a badge is genuine. */
  async verify(token: string) {
    try {
      const p = await this.byToken(token);
      return {
        valid: p.status === 'REGISTERED',
        status: p.status,
        registrationNumber: p.registrationNumber,
        name: fullName(p),
        event: p.event.shortTitle,
        eventDate: p.event.startsAt,
        checkedIn: p.checkedIn,
      };
    } catch {
      return { valid: false, status: 'NOT_FOUND' as const };
    }
  }

  /** Lost-badge recovery: registration number + the phone number used to register. */
  async lookup(registrationNumber: string, phone: string, client: ClientInfo) {
    const p = await this.prisma.participant.findUnique({ where: { registrationNumber } });
    const ok = !!p && !p.deletedAt && p.phone === phone;
    await this.audit.log({ action: 'participant.badge_lookup', client, success: ok, resourceType: 'participant', resourceId: p?.id ?? null });
    if (!ok) throw new NotFoundException({ code: 'NOT_FOUND', message: 'No registration matches those details.' });
    return { token: p!.verificationToken };
  }
}
