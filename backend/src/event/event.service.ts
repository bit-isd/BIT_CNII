import { Injectable, NotFoundException } from '@nestjs/common';
import { Event, RegistrationSettings } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type RegistrationState = 'OPEN' | 'NOT_YET_OPEN' | 'CLOSED' | 'DISABLED';

@Injectable()
export class EventService {
  constructor(private readonly prisma: PrismaService) {}

  async current(): Promise<Event & { registrationSettings: RegistrationSettings }> {
    const event = await this.prisma.event.findFirst({ where: { isCurrent: true }, include: { registrationSettings: true } });
    if (!event || !event.registrationSettings) {
      throw new NotFoundException({ code: 'NO_EVENT', message: 'No current event is configured.' });
    }
    return event as Event & { registrationSettings: RegistrationSettings };
  }

  registrationState(settings: RegistrationSettings, now = new Date()): RegistrationState {
    if (!settings.registrationEnabled) return 'DISABLED';
    if (settings.opensAt && now < settings.opensAt) return 'NOT_YET_OPEN';
    if (settings.closesAt && now > settings.closesAt) return 'CLOSED';
    return 'OPEN';
  }

  registrationMessage(settings: RegistrationSettings, state: RegistrationState): string | null {
    if (state === 'OPEN') return null;
    if (state === 'NOT_YET_OPEN' && settings.opensAt) {
      return `Registration opens on ${settings.opensAt.toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'full', timeStyle: 'short' })} (WAT).`;
    }
    return settings.closedMessage;
  }
}
