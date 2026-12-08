import { Body, Controller, Get, Header, HttpCode, Param, Post, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { z } from 'zod';
import { CategoriesService } from '../categories/categories.service';
import { EventService } from '../event/event.service';
import { PrismaService } from '../prisma/prisma.service';
import { RegistrationService } from '../registration/registration.service';
import { LookupSchema, PublicRegistrationSchema } from '../registration/registration.schemas';
import { Client, type ClientInfo } from '../common/request-context';
import { ZodPipe } from '../common/validation';
import { fullName } from '../common/util';

@ApiTags('public')
@Controller('public')
export class PublicController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventService,
    private readonly categories: CategoriesService,
    private readonly registration: RegistrationService,
  ) {}

  /** Everything the landing page needs: event details, content sections, agenda and registration state. */
  @Get('events/current')
  @Header('Cache-Control', 'no-cache')
  async currentEvent() {
    const event = await this.events.current();
    const settings = event.registrationSettings;
    const state = this.events.registrationState(settings);
    const agenda = await this.prisma.agendaItem.findMany({
      where: { eventId: event.id },
      orderBy: [{ sortOrder: 'asc' }, { startTime: 'asc' }],
      select: { id: true, startTime: true, endTime: true, title: true, responsible: true, description: true, kind: true },
    });
    return {
      data: {
        slug: event.slug,
        title: event.title,
        shortTitle: event.shortTitle,
        theme: event.theme,
        description: event.description,
        organisers: event.organisers,
        hostStatement: event.hostStatement,
        participationNote: event.participationNote,
        venue: { name: event.venueName, address: event.venueAddress, directions: event.venueDirections, mapUrl: event.venueMapUrl },
        timezone: event.timezone,
        arrivalAt: event.arrivalAt,
        startsAt: event.startsAt,
        endsAt: event.endsAt,
        countdown: { enabled: event.showCountdown, target: event.countdownTarget ?? event.startsAt },
        contact: { name: event.contactName, email: event.contactEmail, phone: event.contactPhone },
        content: event.content,
        agenda,
        registration: {
          state,
          isOpen: state === 'OPEN',
          message: this.events.registrationMessage(settings, state),
          opensAt: settings.opensAt,
          closesAt: settings.closesAt,
          privacyNotice: settings.privacyNotice,
        },
      },
    };
  }

  @Get('privacy-policy')
  async privacyPolicy() {
    const event = await this.events.current();
    return { data: { policy: event.registrationSettings.privacyPolicy, contact: { name: event.contactName, email: event.contactEmail, phone: event.contactPhone } } };
  }

  /** Active dropdown options for the registration form (changes apply immediately, no redeploy). */
  @Get('registration/options')
  @Header('Cache-Control', 'no-cache')
  async options() {
    return { data: await this.categories.publicOptions() };
  }

  @Post('registration')
  @HttpCode(201)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async register(@Body(new ZodPipe(PublicRegistrationSchema)) body: z.infer<typeof PublicRegistrationSchema>, @Client() client: ClientInfo) {
    const { privacyAccepted: _p, website: _w, ...input } = body;
    const { participant, replayed } = await this.registration.register(input, { source: 'PUBLIC', client });
    return {
      data: {
        registrationNumber: participant.registrationNumber,
        token: participant.verificationToken,
        fullName: fullName(participant),
        replayed,
      },
    };
  }

  /** Registration lookup for participants who lost their confirmation link. */
  @Post('registration/lookup')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  async lookup(@Body(new ZodPipe(LookupSchema)) body: z.infer<typeof LookupSchema>, @Client() client: ClientInfo) {
    return { data: await this.registration.lookup(body.registrationNumber, body.phone, client) };
  }

  /** Public QR verification: reveals only validity, name, registration number and event. */
  @Get('registration/verify/:token')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async verify(@Param('token') token: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    return { data: await this.registration.verify(token) };
  }

  /** Confirmation page / badge data for the holder of the confirmation token. */
  @Get('registration/:token')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async confirmation(@Param('token') token: string, @Res({ passthrough: true }) res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    return { data: await this.registration.confirmation(token) };
  }
}
