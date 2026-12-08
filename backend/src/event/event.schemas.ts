import { z } from 'zod';
import { cleanMultiline, cleanText } from '../common/util';

const text = (max: number, min = 1) => z.string().transform(cleanText).pipe(z.string().min(min, 'Required').max(max));
const longText = (max: number, min = 1) => z.string().transform(cleanMultiline).pipe(z.string().min(min, 'Required').max(max));
const optionalText = (max: number) =>
  z.preprocess((v) => (v === '' ? null : v), z.string().transform(cleanText).pipe(z.string().max(max)).nullable().optional());
const optionalLong = (max: number) =>
  z.preprocess((v) => (v === '' ? null : v), z.string().transform(cleanMultiline).pipe(z.string().max(max)).nullable().optional());
const httpsUrl = z.preprocess(
  (v) => (v === '' ? null : v),
  z.string().url('Enter a valid URL').max(500).refine((u) => /^https?:\/\//i.test(u), 'Must start with http:// or https://').nullable().optional(),
);
const dateTime = z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date/time').transform((s) => new Date(s));
const optionalDateTime = z.preprocess((v) => (v === '' ? null : v), dateTime.nullable().optional());

export const EventCoreSchema = z
  .object({
    title: text(300),
    shortTitle: text(80),
    theme: text(300),
    description: longText(5000),
    organisers: text(300),
    hostStatement: text(300),
    participationNote: text(200),
    venueName: text(200),
    venueAddress: text(300),
    venueDirections: optionalLong(3000),
    venueMapUrl: httpsUrl,
    arrivalAt: dateTime,
    startsAt: dateTime,
    endsAt: dateTime,
    countdownTarget: optionalDateTime,
    showCountdown: z.boolean(),
    contactName: optionalText(150),
    contactEmail: z.preprocess((v) => (v === '' ? null : v), z.string().trim().toLowerCase().email('Invalid email').max(254).nullable().optional()),
    contactPhone: optionalText(40),
  })
  .partial()
  .superRefine((v, ctx) => {
    if (v.startsAt && v.endsAt && v.endsAt <= v.startsAt) ctx.addIssue({ code: 'custom', path: ['endsAt'], message: 'End must be after start' });
    if (v.arrivalAt && v.startsAt && v.arrivalAt > v.startsAt) ctx.addIssue({ code: 'custom', path: ['arrivalAt'], message: 'Arrival must be before start' });
  });

export const RegistrationSettingsSchema = z
  .object({
    registrationEnabled: z.boolean(),
    opensAt: optionalDateTime,
    closesAt: optionalDateTime,
    closedMessage: longText(1000),
    dedupeByEmail: z.boolean(),
    dedupeByPhone: z.boolean(),
    confirmationMessage: longText(3000),
    privacyNotice: longText(3000),
    privacyPolicy: longText(20000),
  })
  .partial()
  .superRefine((v, ctx) => {
    if (v.opensAt && v.closesAt && v.closesAt <= v.opensAt) ctx.addIssue({ code: 'custom', path: ['closesAt'], message: 'Closing must be after opening' });
  });

const iconName = z.string().regex(/^[A-Za-z0-9]{1,40}$/, 'Invalid icon name');

export const EventContentSchema = z.object({
  about: z.object({ heading: text(150), body: longText(5000) }),
  background: z.object({
    heading: text(150),
    intro: longText(5000),
    presidentialDirective: z.object({ title: text(150), body: longText(5000) }),
    policyAlignment: z.object({
      title: text(150),
      body: longText(3000),
      pillars: z.array(z.object({ name: text(150), description: longText(1000) })).max(10),
    }),
    coreMandate: z.object({ title: text(150), intro: longText(1000, 0), points: z.array(longText(500)).max(15) }),
  }),
  objectives: z.array(z.object({ icon: iconName, title: text(120), description: longText(500) })).max(20),
  stakeholders: z.array(z.object({ icon: iconName, title: text(150) })).max(30),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm (24-hour)');

export const AgendaItemSchema = z
  .object({
    startTime: hhmm,
    endTime: hhmm,
    title: text(300),
    responsible: text(300),
    description: optionalLong(2000),
    kind: z.enum(['SESSION', 'CEREMONY', 'BREAK', 'KEYNOTE', 'NETWORKING']).default('SESSION'),
  })
  .refine((v) => v.endTime > v.startTime, { path: ['endTime'], message: 'End time must be after start time' });

export const ReorderSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(500) });
