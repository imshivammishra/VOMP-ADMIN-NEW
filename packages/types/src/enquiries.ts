// Developed by Builtify.

import { z } from 'zod';

import { isoDateSchema, mobileSchema, paginationSchema, uuidSchema } from './common';

const optionalEmailSchema = z.preprocess((value) => {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') return value;

  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}, z.string().email().optional());

export const enquirySourceSchema = z.enum([
  'QUICK_QUOTE',
  'VENUE_DETAIL_QUOTE',
  'PRICE_BEAT_CHALLENGE',
  'VENUE_PARTNER',
  'CONTACT',
]);
export type EnquirySource = z.infer<typeof enquirySourceSchema>;

export const enquiryStatusSchema = z.enum([
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'CLOSED',
  'SPAM',
]);
export type EnquiryStatus = z.infer<typeof enquiryStatusSchema>;

export const preferredTimeWindowSchema = z.enum([
  'MORNING',
  'AFTERNOON',
  'EVENING',
  'FULL_DAY',
  'FLEXIBLE',
]);
export type PreferredTimeWindow = z.infer<typeof preferredTimeWindowSchema>;

export const enquiryVenueSuggestionStatusSchema = z.enum([
  'SUGGESTED',
  'SHARED',
  'REJECTED',
  'SELECTED',
]);
export type EnquiryVenueSuggestionStatus = z.infer<typeof enquiryVenueSuggestionStatusSchema>;

const enquiryContextValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

export const PRICE_BEAT_QUOTATION_CONTENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export const PRICE_BEAT_QUOTATION_MAX_BYTES = 15 * 1024 * 1024;

export const enquiryAttachmentKindSchema = z.enum(['PRICE_BEAT_QUOTATION']);
export type EnquiryAttachmentKind = z.infer<typeof enquiryAttachmentKindSchema>;

export const enquiryAttachmentSchema = z.object({
  id: uuidSchema,
  kind: enquiryAttachmentKindSchema,
  fileName: z.string().nullable(),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  url: z.string().url(),
  createdAt: z.string().datetime(),
});
export type EnquiryAttachment = z.infer<typeof enquiryAttachmentSchema>;

export const priceBeatQuotationPresignSchema = z
  .object({
    contentType: z.enum(PRICE_BEAT_QUOTATION_CONTENT_TYPES),
    sizeBytes: z.coerce.number().int().positive(),
    fileName: z.string().min(1).max(255).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.sizeBytes > PRICE_BEAT_QUOTATION_MAX_BYTES) {
      ctx.addIssue({
        code: z.ZodIssueCode.too_big,
        type: 'number',
        inclusive: true,
        maximum: PRICE_BEAT_QUOTATION_MAX_BYTES,
        path: ['sizeBytes'],
        message: 'Quotation upload must be 15 MB or smaller',
      });
    }
  });
export type PriceBeatQuotationPresign = z.infer<typeof priceBeatQuotationPresignSchema>;

export const priceBeatQuotationPresignResponseSchema = z.object({
  uploadId: uuidSchema,
  key: z.string().min(1),
  url: z.string().url(),
  requiredHeaders: z.record(z.string(), z.string()),
});
export type PriceBeatQuotationPresignResponse = z.infer<
  typeof priceBeatQuotationPresignResponseSchema
>;

export const priceBeatQuotationUploadSchema = z.object({
  uploadId: uuidSchema,
  key: z.string().min(1).max(512),
  fileName: z.string().min(1).max(255).optional(),
  contentType: z.enum(PRICE_BEAT_QUOTATION_CONTENT_TYPES),
  sizeBytes: z.coerce.number().int().positive().max(PRICE_BEAT_QUOTATION_MAX_BYTES),
});
export type PriceBeatQuotationUpload = z.infer<typeof priceBeatQuotationUploadSchema>;

export const createEnquirySchema = z.object({
  source: enquirySourceSchema,
  name: z.string().min(2).max(120),
  mobile: mobileSchema,
  email: optionalEmailSchema,
  marketingConsent: z.boolean().optional(),
  city: z.string().min(2).max(80).optional(),
  venueId: uuidSchema.optional(),
  venueName: z.string().min(2).max(200).optional(),
  eventType: z.string().min(2).max(60).optional(),
  eventDate: isoDateSchema.optional(),
  eventDateEnd: isoDateSchema.optional(),
  preferredTimeWindow: preferredTimeWindowSchema.optional(),
  localityPreference: z.string().min(1).max(120).optional(),
  venueTypePreference: z.string().min(1).max(120).optional(),
  roomsRequired: z.coerce.number().int().min(0).max(1000).optional(),
  foodPreference: z.string().min(1).max(120).optional(),
  budgetRangeLabel: z.string().min(1).max(120).optional(),
  guestCount: z.coerce.number().int().min(1).max(100000).optional(),
  message: z.string().max(4000).optional(),
  pagePath: z.string().min(1).max(300).optional(),
  context: z.record(enquiryContextValueSchema).default({}),
});
export type CreateEnquiry = z.infer<typeof createEnquirySchema>;

export const createPriceBeatChallengeSchema = z.object({
  name: z.string().min(2).max(120),
  mobile: mobileSchema,
  email: optionalEmailSchema,
  marketingConsent: z.boolean().optional(),
  city: z.string().min(2).max(80).optional(),
  venueName: z.string().min(2).max(200).optional(),
  eventDate: isoDateSchema.optional(),
  guestCount: z.coerce.number().int().min(1).max(100000).optional(),
  message: z.string().max(4000).optional(),
  pagePath: z.string().min(1).max(300).optional(),
  quotation: priceBeatQuotationUploadSchema,
  context: z.record(enquiryContextValueSchema).default({}),
});
export type CreatePriceBeatChallenge = z.infer<typeof createPriceBeatChallengeSchema>;

// Anonymized projection of a price-beat challenge for the public recent
// activity feed. Name is masked (first name + last initial) and contact
// fields are dropped entirely so the feed cannot leak PII.
export const priceBeatRecentChallengeSchema = z.object({
  maskedName: z.string().min(1).max(80),
  city: z.string().min(1).max(80).nullable(),
  venueName: z.string().min(1).max(200).nullable(),
  createdAt: z.string().datetime(),
});
export type PriceBeatRecentChallenge = z.infer<typeof priceBeatRecentChallengeSchema>;

export const priceBeatRecentChallengeListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(20).default(10),
});
export type PriceBeatRecentChallengeListQuery = z.infer<
  typeof priceBeatRecentChallengeListQuerySchema
>;

export const priceBeatRecentChallengeListResponseSchema = z.object({
  items: z.array(priceBeatRecentChallengeSchema),
});
export type PriceBeatRecentChallengeListResponse = z.infer<
  typeof priceBeatRecentChallengeListResponseSchema
>;

export const enquirySchema = createEnquirySchema.extend({
  id: uuidSchema,
  status: enquiryStatusSchema,
  isCampaignLead: z.boolean().default(false),
  campaignLinkId: uuidSchema.optional(),
  campaignSource: z.string().min(1).max(80).optional(),
  campaignMedium: z.string().min(1).max(80).optional(),
  campaignName: z.string().min(1).max(160).optional(),
  campaignCity: z.string().min(1).max(120).optional(),
  attachments: z.array(enquiryAttachmentSchema).default([]),
  adminNotes: z.string().max(4000).optional(),
  lastActionBy: uuidSchema.optional(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Enquiry = z.infer<typeof enquirySchema>;

export const adminEnquiryListQuerySchema = paginationSchema.extend({
  status: enquiryStatusSchema.optional(),
  source: enquirySourceSchema.optional(),
  campaignOnly: z.coerce.boolean().optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  q: z.string().min(1).optional(),
});
export type AdminEnquiryListQuery = z.infer<typeof adminEnquiryListQuerySchema>;

export const adminEnquiryTransitionSchema = z.object({
  to: enquiryStatusSchema.exclude(['NEW']),
  adminNotes: z.string().max(4000).optional(),
});
export type AdminEnquiryTransition = z.infer<typeof adminEnquiryTransitionSchema>;

export const adminEnquiryBulkTransitionSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(100),
  to: enquiryStatusSchema.exclude(['NEW']),
  adminNotes: z.string().max(4000).optional(),
});
export type AdminEnquiryBulkTransition = z.infer<typeof adminEnquiryBulkTransitionSchema>;

export const adminEnquiryBulkTransitionResultSchema = z.object({
  updatedIds: z.array(uuidSchema),
  skipped: z.array(
    z.object({
      id: uuidSchema,
      reason: z.string(),
    }),
  ),
});
export type AdminEnquiryBulkTransitionResult = z.infer<
  typeof adminEnquiryBulkTransitionResultSchema
>;

export const enquiryVenueSuggestionSchema = z.object({
  id: uuidSchema,
  enquiryId: uuidSchema,
  venueId: uuidSchema,
  venueName: z.string(),
  venueSlug: z.string(),
  city: z.string(),
  locality: z.string().nullable(),
  venueType: z.string().nullable(),
  capacityMin: z.number().int(),
  capacityMax: z.number().int(),
  score: z.number().int(),
  reasons: z.array(z.string()),
  sortOrder: z.number().int(),
  status: enquiryVenueSuggestionStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type EnquiryVenueSuggestion = z.infer<typeof enquiryVenueSuggestionSchema>;

export const enquiryVenueSuggestionListResponseSchema = z.object({
  items: z.array(enquiryVenueSuggestionSchema),
});
export type EnquiryVenueSuggestionListResponse = z.infer<
  typeof enquiryVenueSuggestionListResponseSchema
>;
