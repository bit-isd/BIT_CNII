import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { EventService } from '../event/event.service';
import { dayEnd, dayStart } from '../participants/participant-query';

export interface Range {
  from?: string;
  to?: string;
}

const TZ = 'Africa/Lagos';

/** Today's date (YYYY-MM-DD) in the event timezone. */
export function lagosToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Monday of the current week in the event timezone. */
export function lagosWeekStart(now = new Date()): string {
  const today = lagosToday(now);
  const d = new Date(`${today}T12:00:00+01:00`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService, private readonly events: EventService) {}

  private rangeSql(r: Range): Prisma.Sql {
    const parts: Prisma.Sql[] = [];
    if (r.from) parts.push(Prisma.sql`AND p.created_at >= ${dayStart(r.from)}`);
    if (r.to) parts.push(Prisma.sql`AND p.created_at <= ${dayEnd(r.to)}`);
    return parts.length ? Prisma.join(parts, ' ') : Prisma.empty;
  }

  async dashboard(r: Range) {
    const event = await this.events.current();
    const base: Prisma.ParticipantWhereInput = {
      eventId: event.id,
      deletedAt: null,
      ...(r.from || r.to ? { createdAt: { ...(r.from ? { gte: dayStart(r.from) } : {}), ...(r.to ? { lte: dayEnd(r.to) } : {}) } } : {}),
    };
    const active: Prisma.ParticipantWhereInput = { ...base, status: 'REGISTERED' };
    const today = lagosToday();
    const weekStart = lagosWeekStart();

    const [total, todayCount, weekCount, checkedIn, cancelled, duplicates, adminUsers, manual, distinct] = await Promise.all([
      this.prisma.participant.count({ where: active }),
      this.prisma.participant.count({ where: { eventId: event.id, deletedAt: null, status: 'REGISTERED', createdAt: { gte: dayStart(today) } } }),
      this.prisma.participant.count({ where: { eventId: event.id, deletedAt: null, status: 'REGISTERED', createdAt: { gte: dayStart(weekStart) } } }),
      this.prisma.participant.count({ where: { ...active, checkedIn: true } }),
      this.prisma.participant.count({ where: { ...base, status: 'CANCELLED' } }),
      this.prisma.participant.count({ where: { ...base, status: 'DUPLICATE' } }),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.participant.count({ where: { ...active, source: 'ADMIN' } }),
      this.prisma.$queryRaw<{ sectors: bigint; lgas: bigint; orgs: bigint }[]>`
        SELECT count(DISTINCT p.sector_id)::bigint AS sectors, count(DISTINCT p.lga_id)::bigint AS lgas,
               count(DISTINCT lower(p.organisation_name))::bigint AS orgs
        FROM participants p
        WHERE p.event_id = ${event.id}::uuid AND p.deleted_at IS NULL AND p.status = 'REGISTERED' ${this.rangeSql(r)}`,
    ]);

    return {
      kpis: {
        totalRegistered: total,
        registrationsToday: todayCount,
        registrationsThisWeek: weekCount,
        checkedIn,
        pendingCheckIns: total - checkedIn,
        checkInRate: total ? Math.round((checkedIn / total) * 1000) / 10 : 0,
        cancelled,
        duplicates,
        manualRegistrations: manual,
        activeAdminUsers: adminUsers,
        sectorsRepresented: Number(distinct[0]?.sectors ?? 0),
        lgasRepresented: Number(distinct[0]?.lgas ?? 0),
        organisationsRepresented: Number(distinct[0]?.orgs ?? 0),
      },
      event: { startsAt: event.startsAt, shortTitle: event.shortTitle, registrationState: this.events.registrationState(event.registrationSettings) },
      range: { from: r.from ?? null, to: r.to ?? null, today, weekStart },
    };
  }

  async breakdowns(r: Range) {
    const event = await this.events.current();
    const where = Prisma.sql`p.event_id = ${event.id}::uuid AND p.deleted_at IS NULL AND p.status = 'REGISTERED' ${this.rangeSql(r)}`;

    const [trend, bySector, byLga, byOrganisation, bySource, checkInByHour, status] = await Promise.all([
      this.prisma.$queryRaw<{ day: string; count: bigint }[]>`
        SELECT to_char(date_trunc('day', p.created_at AT TIME ZONE ${TZ}), 'YYYY-MM-DD') AS day, count(*)::bigint AS count
        FROM participants p WHERE ${where} GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<{ id: string; label: string; count: bigint; checked_in: bigint }[]>`
        SELECT o.id, o.label, count(*)::bigint AS count, count(*) FILTER (WHERE p.checked_in)::bigint AS checked_in
        FROM participants p JOIN lookup_options o ON o.id = p.sector_id WHERE ${where}
        GROUP BY o.id, o.label, o.sort_order ORDER BY count DESC, o.sort_order`,
      this.prisma.$queryRaw<{ id: string; label: string; count: bigint; checked_in: bigint }[]>`
        SELECT o.id, o.label, count(*)::bigint AS count, count(*) FILTER (WHERE p.checked_in)::bigint AS checked_in
        FROM participants p JOIN lookup_options o ON o.id = p.lga_id WHERE ${where}
        GROUP BY o.id, o.label ORDER BY count DESC, o.label`,
      this.prisma.$queryRaw<{ label: string; count: bigint; checked_in: bigint }[]>`
        SELECT min(p.organisation_name) AS label, count(*)::bigint AS count, count(*) FILTER (WHERE p.checked_in)::bigint AS checked_in
        FROM participants p WHERE ${where}
        GROUP BY lower(p.organisation_name) ORDER BY count DESC, label LIMIT 25`,
      this.prisma.$queryRaw<{ source: string; count: bigint }[]>`
        SELECT p.source::text AS source, count(*)::bigint AS count FROM participants p WHERE ${where} GROUP BY 1`,
      this.prisma.$queryRaw<{ hour: string; count: bigint }[]>`
        SELECT to_char(date_trunc('hour', p.checked_in_at AT TIME ZONE ${TZ}), 'YYYY-MM-DD HH24:00') AS hour, count(*)::bigint AS count
        FROM participants p WHERE ${where} AND p.checked_in GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<{ status: string; count: bigint }[]>`
        SELECT p.status::text AS status, count(*)::bigint AS count FROM participants p
        WHERE p.event_id = ${event.id}::uuid AND p.deleted_at IS NULL ${this.rangeSql(r)} GROUP BY 1`,
    ]);

    const n = (v: bigint) => Number(v);
    let cumulative = 0;
    return {
      trend: trend.map((t) => {
        cumulative += n(t.count);
        return { day: t.day, count: n(t.count), cumulative };
      }),
      bySector: bySector.map((s) => ({ id: s.id, label: s.label, count: n(s.count), checkedIn: n(s.checked_in) })),
      byLga: byLga.map((s) => ({ id: s.id, label: s.label, count: n(s.count), checkedIn: n(s.checked_in) })),
      byOrganisation: byOrganisation.map((s) => ({ label: s.label, count: n(s.count), checkedIn: n(s.checked_in) })),
      bySource: bySource.map((s) => ({ source: s.source, count: n(s.count) })),
      checkInByHour: checkInByHour.map((h) => ({ hour: h.hour, count: n(h.count) })),
      statusDistribution: status.map((s) => ({ status: s.status, count: n(s.count) })),
    };
  }
}
