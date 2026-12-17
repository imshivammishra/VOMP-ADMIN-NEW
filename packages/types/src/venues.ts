// Developed by Builtify.

import { z } from 'zod';

import { paginationSchema, publicCountryCodeSchema, uuidSchema } from './common';

export const venueStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);
export type VenueStatus = z.infer<typeof venueStatusSchema>;

const repeatedTextQueryParamSchema = (maxLength: number) =>
  z.preprocess((value) => {
    if (value === undefined || value === null) return undefined;
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') return [value];

    // Nest/Express may hand us an object-like query value once repeated params
    // grow beyond the parser's compact-array threshold (for example when many
    // localities are selected). Accept its string values as a flattened list.
    if (typeof value === 'object') {
      return Object.values(value as Record<string, unknown>);
    }

    return value;
  }, z.array(z.string().trim().min(1).max(maxLength)).optional())
  .transform((value) => {
    if (value === undefined) return undefined;
    return Array.from(new Set(value));
  });

export const eventTypeSchema = z.enum([
  'WEDDING',
  'BIRTHDAY',
  'CORPORATE',
  'ENGAGEMENT',
  'ANNIVERSARY',
  'CONFERENCE',
  'OTHER',
]);
export type EventType = z.infer<typeof eventTypeSchema>;

export const venueListQuerySchema = paginationSchema.extend({
  countryCode: publicCountryCodeSchema.optional(),
  city: z.string().min(1).optional(),
  locality: repeatedTextQueryParamSchema(160),
  venueType: repeatedTextQueryParamSchema(120),
  roomCount: repeatedTextQueryParamSchema(120),
  q: z.string().min(1).optional(),
  tag: z.string().min(1).max(80).optional(),
  eventType: eventTypeSchema.optional(),
  guestsMin: z.coerce.number().int().min(1).optional(),
  guestsMax: z.coerce.number().int().min(1).optional(),
  ratingMin: z.coerce.number().min(0).max(5).optional(),
  parking: repeatedTextQueryParamSchema(160),
  foodPreference: repeatedTextQueryParamSchema(120),
  venueArea: repeatedTextQueryParamSchema(120),
  facility: repeatedTextQueryParamSchema(120),
  // Optional coordinates for "Use my location". When both are present with
  // `sort=distance`, the listing is ordered from the visitor's position.
  nearLat: z.coerce.number().min(-90).max(90).optional(),
  nearLng: z.coerce.number().min(-180).max(180).optional(),
  sort: z
    .enum(['recent', 'capacity_asc', 'capacity_desc', 'rating_desc', 'distance'])
    .default('recent'),
});
export type VenueListQuery = z.infer<typeof venueListQuerySchema>;

export const publicVenueCitiesQuerySchema = z.object({
  countryCode: publicCountryCodeSchema.optional(),
});
export type PublicVenueCitiesQuery = z.infer<typeof publicVenueCitiesQuerySchema>;

export const publicVenueCitiesResponseSchema = z.object({
  items: z.array(z.string().min(1).max(160)),
});
export type PublicVenueCitiesResponse = z.infer<typeof publicVenueCitiesResponseSchema>;

export const homeVenueListQuerySchema = z.object({
  countryCode: publicCountryCodeSchema.optional(),
  pageSize: z.coerce.number().int().min(1).max(12).default(6),
  city: z.string().min(1).optional(),
});
export type HomeVenueListQuery = z.infer<typeof homeVenueListQuerySchema>;

export const homeVenueGalleryQuerySchema = z.object({
  countryCode: publicCountryCodeSchema.optional(),
  limit: z.coerce.number().int().min(1).max(12).default(8),
});
export type HomeVenueGalleryQuery = z.infer<typeof homeVenueGalleryQuerySchema>;

export const mediaItemSchema = z.object({
  id: uuidSchema,
  url: z.string().url(),
  thumbnailUrl: z.string().url().nullable(),
  galleryUrl: z.string().url().nullable(),
  kind: z.enum(['IMAGE', 'VIDEO']),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});

export const venueSummarySchema = z.object({
  id: uuidSchema,
  countryCode: publicCountryCodeSchema,
  slug: z.string(),
  name: z.string(),
  city: z.string(),
  locality: z.string().nullable(),
  venueType: z.string().nullable(),
  rating: z.number().nullable(),
  reviewLabel: z.string().nullable(),
  rooms: z.string().nullable(),
  parking: z.string().nullable(),
  foodPreference: z.string().nullable(),
  venueAreas: z.array(z.string()),
  facilities: z.array(z.string()),
  tags: z.array(z.string()),
  badges: z.array(z.string()),
  isPartner: z.boolean(),
  summary: z.string().nullable(),
  capacityMin: z.number().int(),
  capacityMax: z.number().int(),
  eventTypes: z.array(eventTypeSchema),
  coverImageUrl: z.string().url().nullable(),
  galleryImageUrls: z.array(z.string().url()),
  pricingCtaLabel: z.string(),
  quoteRequired: z.literal(true),
});
export type VenueSummary = z.infer<typeof venueSummarySchema>;

export const venueDetailSchema = venueSummarySchema.extend({
  description: z.string(),
  amenities: z.array(z.string()),
  policies: z.string().nullable(),
  addressLine: z.string(),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  media: z.array(mediaItemSchema),
});
export type VenueDetail = z.infer<typeof venueDetailSchema>;

export const homeVenueGalleryItemSchema = z.object({
  id: uuidSchema,
  countryCode: publicCountryCodeSchema,
  slug: z.string(),
  name: z.string(),
  city: z.string(),
  imageUrl: z.string().url(),
  imageWidth: z.number().int().positive().nullable(),
  imageHeight: z.number().int().positive().nullable(),
});
export type HomeVenueGalleryItem = z.infer<typeof homeVenueGalleryItemSchema>;

export const homeVenueGalleryResponseSchema = z.object({
  items: z.array(homeVenueGalleryItemSchema),
});
export type HomeVenueGalleryResponse = z.infer<typeof homeVenueGalleryResponseSchema>;
