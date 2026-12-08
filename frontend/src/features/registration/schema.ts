import { z } from 'zod';

/** Client-side mirror of the server rules (the server remains authoritative). */
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u;
const name = (label: string) =>
  z.string().trim().min(1, `${label} is required`).max(80, `${label} is too long`).regex(NAME_RE, `${label} may contain letters, spaces, apostrophes, hyphens and full stops only`);

export function looksLikePhone(v: string) {
  const s = v.replace(/[\s\-().]/g, '');
  return /^(\+|00)[1-9]\d{7,14}$/.test(s) || /^0\d{10}$/.test(s) || /^234\d{10}$/.test(s) || /^[789]\d{9}$/.test(s);
}

export const registrationBase = z.object({
    titleId: z.string().optional(),
    titleOther: z.string().trim().max(40).optional(),
    firstName: name('First name'),
    middleName: z.union([z.literal(''), name('Middle name')]).optional(),
    lastName: name('Last name'),
    designation: z.string().trim().min(2, 'Designation / job title is required').max(150),
    email: z.union([z.literal(''), z.string().trim().email('Enter a valid email address').max(254)]).optional(),
    phone: z.string().trim().min(1, 'Phone number is required').refine(looksLikePhone, 'Enter a valid phone number, e.g. 0803 123 4567 or +234 803 123 4567'),
    sectorId: z.string().min(1, 'Select your stakeholder sector'),
    sectorOther: z.string().trim().max(150).optional(),
    organisationId: z.string().optional(),
    organisationName: z.string().trim().max(200).optional(),
    lgaId: z.string().min(1, 'Select an LGA (or "Not Applicable")'),
    privacyAccepted: z.boolean().refine((v) => v, 'Please confirm you have read the privacy notice'),
    website: z.string().optional(),
});

export function requireOrganisation(v: { organisationId?: string; organisationName?: string }, ctx: z.RefinementCtx) {
  if (!v.organisationId && (!v.organisationName || v.organisationName.length < 2)) {
    ctx.addIssue({ code: 'custom', path: ['organisationName'], message: 'Enter your organisation, ministry, agency or institution' });
  }
}

export const registrationSchema = registrationBase.superRefine(requireOrganisation);

export type RegistrationForm = z.infer<typeof registrationSchema>;

export const REQUIRED_FIELDS: (keyof RegistrationForm)[] = ['firstName', 'lastName', 'designation', 'phone', 'sectorId', 'lgaId', 'privacyAccepted'];

/** Convert form values to the API payload (empty strings dropped). */
export function toPayload(v: RegistrationForm) {
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v)) {
    if (val === '' || val === undefined) continue;
    out[k] = typeof val === 'string' ? val.trim() : val;
  }
  if (out.organisationId) delete out.organisationName;
  return out;
}
