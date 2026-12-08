import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { boolQuery, csvList, pageQuery } from '../common/validation';
import { displayTitle, fullName, maskEmail, maskPhone, normalisePhone } from '../common/util';

const ymd = z.preprocess((v) => (v === '' ? undefined : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional());

export const SORT_FIELDS = [
  'registrationNumber', 'name', 'createdAt', 'organisationName', 'designation', 'sector', 'lga', 'status', 'checkedIn', 'checkedInAt', 'email', 'phone',
] as const;

export const ParticipantFilterSchema = z.object({
  q: z.string().trim().max(100).optional(),
  sectorIds: csvList(),
  lgaIds: csvList(),
  organisationIds: csvList(),
  organisation: z.string().trim().max(200).optional(),
  status: csvList(z.enum(['REGISTERED', 'CANCELLED', 'DUPLICATE'])),
  source: z.enum(['PUBLIC', 'ADMIN']).optional(),
  checkedIn: boolQuery,
  from: ymd,
  to: ymd,
  archived: z.enum(['exclude', 'only', 'include']).default('exclude'),
  ids: csvList(),
});

export const ParticipantListSchema = ParticipantFilterSchema.extend({
  ...pageQuery,
  sort: z.enum(SORT_FIELDS).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

export type ParticipantFilter = z.infer<typeof ParticipantFilterSchema>;

/** Event-local (Africa/Lagos, UTC+1, no DST) day boundaries. */
export function dayStart(ymdStr: string): Date {
  return new Date(`${ymdStr}T00:00:00.000+01:00`);
}
export function dayEnd(ymdStr: string): Date {
  return new Date(`${ymdStr}T23:59:59.999+01:00`);
}

export function buildParticipantWhere(eventId: string, f: ParticipantFilter): Prisma.ParticipantWhereInput {
  const and: Prisma.ParticipantWhereInput[] = [{ eventId }];
  if (f.archived === 'exclude') and.push({ deletedAt: null });
  else if (f.archived === 'only') and.push({ deletedAt: { not: null } });
  if (f.ids?.length) and.push({ id: { in: f.ids } });
  if (f.sectorIds?.length) and.push({ sectorId: { in: f.sectorIds } });
  if (f.lgaIds?.length) and.push({ lgaId: { in: f.lgaIds } });
  if (f.organisationIds?.length) and.push({ organisationId: { in: f.organisationIds } });
  if (f.organisation) and.push({ organisationName: { contains: f.organisation, mode: 'insensitive' } });
  if (f.status?.length) and.push({ status: { in: f.status } });
  if (f.source) and.push({ source: f.source });
  if (f.checkedIn !== undefined) and.push({ checkedIn: f.checkedIn });
  if (f.from) and.push({ createdAt: { gte: dayStart(f.from) } });
  if (f.to) and.push({ createdAt: { lte: dayEnd(f.to) } });
  if (f.q) {
    for (const token of f.q.split(/\s+/).filter(Boolean).slice(0, 6)) {
      const or: Prisma.ParticipantWhereInput[] = [
        { firstName: { contains: token, mode: 'insensitive' } },
        { middleName: { contains: token, mode: 'insensitive' } },
        { lastName: { contains: token, mode: 'insensitive' } },
        { email: { contains: token, mode: 'insensitive' } },
        { phone: { contains: token } },
        { registrationNumber: { contains: token, mode: 'insensitive' } },
        { organisationName: { contains: token, mode: 'insensitive' } },
        { designation: { contains: token, mode: 'insensitive' } },
      ];
      const asPhone = /^[+\d][\d\s-]{6,}$/.test(token) ? normalisePhone(token) : null;
      if (asPhone) or.push({ phone: asPhone });
      and.push({ OR: or });
    }
  }
  return { AND: and };
}

export function buildOrderBy(sort: (typeof SORT_FIELDS)[number], order: 'asc' | 'desc'): Prisma.ParticipantOrderByWithRelationInput[] {
  switch (sort) {
    case 'name': return [{ lastName: order }, { firstName: order }];
    case 'sector': return [{ sector: { label: order } }, { createdAt: 'desc' }];
    case 'lga': return [{ lga: { label: order } }, { createdAt: 'desc' }];
    case 'checkedInAt': return [{ checkedInAt: { sort: order, nulls: 'last' } }];
    case 'email': return [{ email: { sort: order, nulls: 'last' } }];
    default: return [{ [sort]: order }, { registrationSeq: 'desc' }];
  }
}

export const participantInclude = {
  title: { select: { id: true, label: true, requiresDetail: true } },
  sector: { select: { id: true, label: true, requiresDetail: true } },
  lga: { select: { id: true, label: true } },
  organisation: { select: { id: true, label: true } },
  checkedInBy: { select: { id: true, fullName: true } },
  createdBy: { select: { id: true, fullName: true } },
  updatedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.ParticipantInclude;

export type ParticipantRow = Prisma.ParticipantGetPayload<{ include: typeof participantInclude }>;

/** API representation; contact details are masked for users without participants.view_contact. */
export function serializeParticipant(p: ParticipantRow, canViewContact: boolean) {
  return {
    id: p.id,
    registrationNumber: p.registrationNumber,
    title: displayTitle(p) || null,
    titleId: p.titleId,
    titleOther: p.titleOther,
    firstName: p.firstName,
    middleName: p.middleName,
    lastName: p.lastName,
    fullName: fullName(p),
    designation: p.designation,
    email: canViewContact ? p.email : maskEmail(p.email),
    phone: canViewContact ? p.phone : maskPhone(p.phone),
    contactMasked: !canViewContact,
    sector: p.sector ? { id: p.sector.id, label: p.sector.requiresDetail && p.sectorOther ? `${p.sector.label}: ${p.sectorOther}` : p.sector.label } : null,
    sectorId: p.sectorId,
    sectorOther: p.sectorOther,
    organisationName: p.organisationName,
    organisationId: p.organisationId,
    lga: p.lga,
    lgaId: p.lgaId,
    status: p.status,
    source: p.source,
    duplicateOfId: p.duplicateOfId,
    checkedIn: p.checkedIn,
    checkedInAt: p.checkedInAt,
    checkedInBy: p.checkedInBy,
    adminNotes: p.adminNotes,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    deletedAt: p.deletedAt,
    createdBy: p.createdBy,
    updatedBy: p.updatedBy,
  };
}
