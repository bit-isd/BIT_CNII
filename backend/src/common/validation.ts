import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { z, ZodType } from 'zod';

/** Validate & strip input with a zod schema. Unknown keys are dropped (mass-assignment protection). */
@Injectable()
export class ZodPipe<T extends ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown, _meta: ArgumentMetadata): z.infer<T> {
    return parseOrThrow(this.schema, value);
  }
}

export function parseOrThrow<T extends ZodType>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    const fields: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      if (!fields[key]) fields[key] = issue.message;
    }
    throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Some fields are invalid.', fields });
  }
  return result.data;
}

// ── Reusable schema pieces ──
export const uuid = z.string().uuid('Invalid identifier');
export const optionalUuid = z.preprocess((v) => (v === '' || v === null ? undefined : v), uuid.optional());
export const pageQuery = {
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(25),
};
/** Accepts `a,b,c`, repeated query keys or a JSON array. Defaults to a list of UUIDs. */
export function csvList(): z.ZodType<string[] | undefined>;
export function csvList<T extends z.ZodType>(inner: T): z.ZodType<z.output<T>[] | undefined>;
export function csvList(inner: z.ZodType = uuid): z.ZodType {
  return z.preprocess((v) => {
    if (v === undefined || v === '' || v === null) return undefined;
    if (Array.isArray(v)) return v.flatMap((x) => String(x).split(',')).filter(Boolean);
    return String(v).split(',').filter(Boolean);
  }, z.array(inner).max(500).optional());
}
export const boolQuery = z.preprocess(
  (v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : undefined),
  z.boolean().optional(),
);
export const isoDate = z.preprocess(
  (v) => (v === '' || v === null ? undefined : v),
  z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date').optional(),
);
