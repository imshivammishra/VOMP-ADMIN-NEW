// Developed by Builtify.

import { z } from 'zod';

import { isoDateSchema, paginationSchema, uuidSchema } from './common';

/** Lifecycle status of a newsletter / campaign subscriber. */
export const subscriberStatusSchema = z.enum([
  'SUBSCRIBED',
  'UNSUBSCRIBED',
  'BOUNCED',
  'SUPPRESSED',
]);
export type SubscriberStatus = z.infer<typeof subscriberStatusSchema>;

/** Coded reasons a user may pick when unsubscribing. */
export const unsubscribeReasonSchema = z.enum([
  'NO_LONGER_NEEDED',
  'TOO_FREQUENT',
  'NOT_RELEVANT',
  'FOUND_MY_VENUE',
  'NEVER_SUBSCRIBED',
  'OTHER',
]);
export type UnsubscribeReason = z.infer<typeof unsubscribeReasonSchema>;

/**
 * Normalised email: trimmed + lowercased so the same address is never stored
 * twice with different casing. Applied identically on client and server.
 */
const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254);

const optionalName = z.string().trim().min(1).max(120).optional();
const optionalCity = z.string().trim().min(1).max(80).optional();
const optionalSource = z.string().trim().min(1).max(60).optional();

// ── Public subscribe ─────────────────────────────────────────────────────────

export const createSubscriberSchema = z.object({
  email: emailSchema,
  name: optionalName,
  city: optionalCity,
  source: optionalSource,
  /** Explicit marketing consent from the footer checkbox. */
  consent: z.boolean().optional(),
});
export type CreateSubscriber = z.infer<typeof createSubscriberSchema>;

export const subscribeResultSchema = z.object({
  status: subscriberStatusSchema,
  /** True when this call created a brand-new subscriber row. */
  isNew: z.boolean(),
  /** True when an existing UNSUBSCRIBED address was re-activated. */
  reactivated: z.boolean(),
  message: z.string(),
});
export type SubscribeResult = z.infer<typeof subscribeResultSchema>;

// ── Public unsubscribe ───────────────────────────────────────────────────────

export const unsubscribeVerifyQuerySchema = z.object({
  token: z.string().min(16).max(256),
});
export type UnsubscribeVerifyQuery = z.infer<typeof unsubscribeVerifyQuerySchema>;

export const unsubscribeVerifyResultSchema = z.object({
  valid: z.boolean(),
  /** Masked for display only, e.g. `p***a@example.com`. Absent when invalid. */
  maskedEmail: z.string().optional(),
  status: subscriberStatusSchema.optional(),
  /** True when the address is already unsubscribed (idempotent display). */
  alreadyUnsubscribed: z.boolean(),
});
export type UnsubscribeVerifyResult = z.infer<typeof unsubscribeVerifyResultSchema>;

export const submitUnsubscribeSchema = z.object({
  token: z.string().min(16).max(256),
  reason: unsubscribeReasonSchema.optional(),
  feedback: z.string().trim().max(2000).optional(),
});
export type SubmitUnsubscribe = z.infer<typeof submitUnsubscribeSchema>;

export const submitUnsubscribeResultSchema = z.object({
  status: subscriberStatusSchema,
  maskedEmail: z.string().optional(),
  message: z.string(),
});
export type SubmitUnsubscribeResult = z.infer<typeof submitUnsubscribeResultSchema>;

// ── Admin listing & detail ───────────────────────────────────────────────────

export const subscriberSchema = z.object({
  id: uuidSchema,
  email: z.string(),
  name: z.string().nullable(),
  city: z.string().nullable(),
  phone: z.string().nullable(),
  source: z.string().nullable(),
  status: subscriberStatusSchema,
  consentAt: z.string().datetime().nullable(),
  subscribedAt: z.string().datetime(),
  unsubscribedAt: z.string().datetime().nullable(),
  unsubscribeReason: unsubscribeReasonSchema.nullable(),
  unsubscribeFeedback: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Subscriber = z.infer<typeof subscriberSchema>;

export const adminSubscriberListQuerySchema = paginationSchema.extend({
  status: subscriberStatusSchema.optional(),
  city: z.string().trim().min(1).max(80).optional(),
  source: z.string().trim().min(1).max(60).optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  q: z.string().trim().min(1).max(120).optional(),
});
export type AdminSubscriberListQuery = z.infer<typeof adminSubscriberListQuerySchema>;

/** Admin status change for a single subscriber (manual moderation). */
export const adminSubscriberUpdateSchema = z.object({
  status: subscriberStatusSchema,
  /** Optional note recorded against the change (e.g. why suppressed). */
  note: z.string().trim().max(2000).optional(),
});
export type AdminSubscriberUpdate = z.infer<typeof adminSubscriberUpdateSchema>;

/** CSV export filters. Defaults to SUBSCRIBED when status is omitted. */
export const adminSubscriberExportQuerySchema = z.object({
  status: subscriberStatusSchema.optional(),
  city: z.string().trim().min(1).max(80).optional(),
  source: z.string().trim().min(1).max(60).optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
});
export type AdminSubscriberExportQuery = z.infer<typeof adminSubscriberExportQuerySchema>;

export const adminSubscriberFilterOptionsResponseSchema = z.object({
  cities: z.array(z.string()),
  sources: z.array(z.string()),
});
export type AdminSubscriberFilterOptionsResponse = z.infer<
  typeof adminSubscriberFilterOptionsResponseSchema
>;

export const adminSubscriberUnsubscribeLinkResultSchema = z.object({
  unsubscribeUrl: z.string().url(),
  // Stateless HMAC tokens are bound to the subscriber id, so generating a new
  // link never invalidates links issued earlier for the same contact.
  invalidatesPreviousLinks: z.literal(false),
});
export type AdminSubscriberUnsubscribeLinkResult = z.infer<
  typeof adminSubscriberUnsubscribeLinkResultSchema
>;

// ── Phase 4: recipient export with dynamic placeholder columns ────────────────

/**
 * Placeholder column name rule. Template variable names are identifier-style
 * and may be camelCase (e.g. `venueName`) or snake_case (e.g. `unsubscribe_url`),
 * so we accept either. The value only becomes a CSV header cell (escaped by the
 * exporter), so this is purely a safety guard against control chars / commas.
 */
const placeholderColumnSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z][A-Za-z0-9_]*$/,
    'Placeholder must start with a letter and use only letters, numbers or underscores',
  )
  .max(60);

/**
 * Export eligible (SUBSCRIBED) subscribers as a recipient CSV whose columns are
 * driven by the current template placeholders. Known fields (email/name/city)
 * are pre-filled; unknown placeholders are left blank for the admin to fill in
 * before re-uploading. The CSV is streamed and never stored server-side or on
 * S3. When explicitly requested, `unsubscribe_url` is generated server-side so
 * exported rows can be used outside the validated send flow.
 */
export const adminSubscriberExportRecipientsSchema = z.object({
  filters: z
    .object({
      city: z.string().trim().min(1).max(80).optional(),
      source: z.string().trim().min(1).max(60).optional(),
      from: isoDateSchema.optional(),
      to: isoDateSchema.optional(),
    })
    .default({}),
  /** Placeholder columns to include after the email column. */
  placeholders: z.array(placeholderColumnSchema).max(50).default([]),
});
export type AdminSubscriberExportRecipients = z.infer<
  typeof adminSubscriberExportRecipientsSchema
>;
