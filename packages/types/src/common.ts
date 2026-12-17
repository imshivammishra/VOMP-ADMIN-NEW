// Developed by Builtify.

/** Shared primitives reused across all entities. */
import { z } from 'zod';

/** Indian mobile in E.164: +91 followed by 10 digits starting 6-9. */
export const mobileSchema = z
  .string()
  .regex(/^\+91[6-9]\d{9}$/, 'Mobile must be a valid Indian number in +91XXXXXXXXXX format');

/** 6-digit numeric OTP. */
export const otpSchema = z.string().regex(/^\d{6}$/, 'OTP must be 6 digits');

/** UUID v4. */
export const uuidSchema = z.string().uuid('Invalid id');

/** Public route country code (lowercase ISO alpha-2). */
export const publicCountryCodeSchema = z
  .string()
  .trim()
  .regex(/^[a-z]{2}$/, 'Country code must be a lowercase ISO alpha-2 value');
export type PublicCountryCode = z.infer<typeof publicCountryCodeSchema>;

/** ISO date (YYYY-MM-DD), no timezone, calendar-correct.
 *
 * The regex gate ensures the shape; the `.refine` catches impossible dates
 * like 2026-02-29 (non-leap) before they ever reach service or repository
 * code. This means date preference parsers receive a valid calendar string. */
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine((v) => {
    const [year, month, day] = v.split('-').map(Number) as [number, number, number];
    const d = new Date(Date.UTC(year, month - 1, day));
    return (
      d.getUTCFullYear() === year &&
      d.getUTCMonth() + 1 === month &&
      d.getUTCDate() === day
    );
  }, 'Date is not a valid calendar date (e.g. 2026-02-29 does not exist)');

/** Pagination request shared across listing endpoints. */
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type Pagination = z.infer<typeof paginationSchema>;

/** Standard listing response wrapper. */
export const paginatedSchema = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  });

/** RFC 7807 problem response (matches HttpExceptionFilter on the api). */
export const problemSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  errors: z.record(z.array(z.string())).optional(),
});
export type Problem = z.infer<typeof problemSchema>;
