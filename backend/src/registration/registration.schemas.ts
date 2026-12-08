import { z } from 'zod';
import { cleanText, normalisePhone } from '../common/util';

const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}' .\-]*$/u;

const name = (label: string, max = 80) =>
  z
    .string({ error: `${label} is required` })
    .transform(cleanText)
    .pipe(
      z
        .string()
        .min(1, `${label} is required`)
        .max(max, `${label} is too long`)
        .regex(NAME_RE, `${label} may contain letters, spaces, apostrophes, hyphens and full stops only`),
    );

const freeText = (label: string, max: number, min = 1) =>
  z
    .string({ error: `${label} is required` })
    .transform(cleanText)
    .pipe(z.string().min(min, `${label} is required`).max(max, `${label} is too long`));

const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === '' || v === null ? undefined : v), schema.optional());

export const phoneField = z
  .string({ error: 'Phone number is required' })
  .trim()
  .min(1, 'Phone number is required')
  .max(25, 'Phone number is too long')
  .transform((v, ctx) => {
    const n = normalisePhone(v);
    if (!n) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid phone number, e.g. 0803 123 4567 or +234 803 123 4567' });
      return z.NEVER;
    }
    return n;
  });

export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .email('Enter a valid email address');

const id = (msg: string) => z.string({ error: msg }).uuid(msg);

/** Fields common to public registration and admin manual registration/editing. */
export const ParticipantFields = z.object({
  titleId: optional(id('Select a title')),
  titleOther: optional(freeText('Title', 40)),
  firstName: name('First name'),
  middleName: optional(name('Middle name')),
  lastName: name('Last name'),
  designation: freeText('Designation / job title', 150, 2),
  email: optional(emailField),
  phone: phoneField,
  sectorId: id('Select your stakeholder sector'),
  sectorOther: optional(freeText('Sector', 150)),
  organisationId: optional(id('Select an organisation')),
  organisationName: optional(freeText('Organisation name', 200, 2)),
  lgaId: id('Select an LGA (or "Not Applicable")'),
});

export type ParticipantInput = z.infer<typeof ParticipantFields>;

export const PublicRegistrationSchema = ParticipantFields.extend({
  privacyAccepted: z.literal(true, { error: 'Please confirm you have read the privacy notice' }),
  /** Honeypot: real users never see or fill this field. */
  website: z.string().max(0, 'Invalid submission').optional(),
}).superRefine(requireOrganisation);

export const AdminCreateParticipantSchema = ParticipantFields.extend({
  adminNotes: optional(z.string().transform(cleanText).pipe(z.string().max(2000))),
  /** Administrator explicitly resolves a known duplicate by creating a separate record. */
  allowDuplicate: z.boolean().optional(),
}).superRefine(requireOrganisation);

export const AdminUpdateParticipantSchema = ParticipantFields.extend({
  status: z.enum(['REGISTERED', 'CANCELLED', 'DUPLICATE']).optional(),
  adminNotes: z.preprocess((v) => (v === '' ? null : v), z.string().transform(cleanText).pipe(z.string().max(2000)).nullable().optional()),
})
  .partial()
  .extend({
    // Explicit nulls clear optional fields on update.
    middleName: z.preprocess((v) => (v === '' ? null : v), name('Middle name').nullable().optional()),
    email: z.preprocess((v) => (v === '' ? null : v), emailField.nullable().optional()),
    titleId: z.preprocess((v) => (v === '' ? null : v), id('Select a title').nullable().optional()),
    organisationId: z.preprocess((v) => (v === '' ? null : v), id('Select an organisation').nullable().optional()),
  });

function requireOrganisation(v: { organisationId?: string; organisationName?: string }, ctx: z.RefinementCtx) {
  if (!v.organisationId && !v.organisationName) {
    ctx.addIssue({ code: 'custom', path: ['organisationName'], message: 'Enter your organisation, ministry, agency or institution' });
  }
}

export const LookupSchema = z.object({
  registrationNumber: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,20}-\d{6}$/, 'Enter your registration number, e.g. BITCNII26-000123'),
  phone: phoneField,
});
