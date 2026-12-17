// Developed by Builtify.

import { z } from 'zod';

import { uuidSchema } from './common';

export const trackingEventTypeSchema = z.enum([
  'PAGE_VIEW',
  'VENUE_VIEW',
  'SEARCH_SUBMIT',
  'FILTER_CHANGE',
  'ENQUIRY_CLICK',
  'ENQUIRY_SUBMIT',
  'FAVOURITE_ADD',
  'AUTH_LOGIN',
]);
export type TrackingEventType = z.infer<typeof trackingEventTypeSchema>;

/**
 * One client-side event.
 *
 * Per the SOW, the public web batches events and POSTs via
 * `navigator.sendBeacon` on unload. The API hashes IP server-side and never
 * stores the raw value.
 */
export const trackingEventInputSchema = z.object({
  type: trackingEventTypeSchema,
  sessionId: z.string().min(8).max(64),
  url: z.string().url().max(2000),
  referrer: z.string().url().max(2000).optional(),
  /** Optional structured payload. Keep it small and PII-free. */
  properties: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).default({}),
  /** Client clock at the moment of the event. Server clamps to ±24h. */
  occurredAt: z.string().datetime(),
  /** Authenticated userId is taken from the JWT, never trusted from the body. */
  userId: uuidSchema.optional(),
});
export type TrackingEventInput = z.infer<typeof trackingEventInputSchema>;

export const trackingBatchSchema = z.object({
  events: z.array(trackingEventInputSchema).min(1).max(50),
});
export type TrackingBatch = z.infer<typeof trackingBatchSchema>;

export const trackingIngestResultSchema = z.object({
  accepted: z.number().int().min(0),
  rejected: z.number().int().min(0),
});
export type TrackingIngestResult = z.infer<typeof trackingIngestResultSchema>;
