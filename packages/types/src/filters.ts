// Developed by Builtify.

import { z } from 'zod';

import { paginationSchema, publicCountryCodeSchema, uuidSchema } from './common';

export const venueFilterGroupSchema = z.enum([
  'QUICK_FILTER',
  'VENUE_TYPE',
  'GUEST_COUNT',
  'FOOD_PREFERENCE',
  'VENUE_AREA',
  'FACILITY',
  'ROOM_COUNT',
  'RATING',
  'REVIEW_LABEL',
  'PARKING',
  'BADGE',
  'AMENITY',
]);
export type VenueFilterGroup = z.infer<typeof venueFilterGroupSchema>;

const filterLabelSchema = z.string().trim().min(1).max(120);
const filterValueSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, 'Use lowercase letters, numbers, hyphens, or underscores.');

export const venueFilterOptionSchema = z.object({
  id: uuidSchema,
  group: venueFilterGroupSchema,
  key: z.string().min(1).max(120),
  label: filterLabelSchema,
  value: filterValueSchema,
  icon: z.string().min(1).max(80).nullable(),
  parentLabel: z.string().min(1).max(120).nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type VenueFilterOption = z.infer<typeof venueFilterOptionSchema>;

export const publicVenueFilterOptionSchema = venueFilterOptionSchema.pick({
  id: true,
  group: true,
  label: true,
  value: true,
  icon: true,
  parentLabel: true,
  sortOrder: true,
});
export type PublicVenueFilterOption = z.infer<typeof publicVenueFilterOptionSchema>;

export const publicVenueFiltersQuerySchema = z.object({
  countryCode: publicCountryCodeSchema.optional(),
  city: z.string().trim().min(1).max(120).optional(),
});
export type PublicVenueFiltersQuery = z.infer<typeof publicVenueFiltersQuerySchema>;

export const publicVenueFiltersResponseSchema = z.object({
  items: z.array(publicVenueFilterOptionSchema),
  localities: z.array(z.string().min(1).max(160)),
  controls: z.array(
    z.object({
      key: z.string().trim().min(1).max(120),
      label: z.string().trim().min(1).max(120),
      kind: z.enum(['CITY', 'SIDEBAR_GROUP', 'QUICK_FILTER']),
      sourceGroup: z.string().trim().min(1).max(80).nullable(),
      sourceValue: z.string().trim().min(1).max(120).nullable(),
      sortOrder: z.number().int().min(0).max(100),
      isVisible: z.boolean(),
      isActive: z.boolean(),
    }),
  ),
});
export type PublicVenueFiltersResponse = z.infer<typeof publicVenueFiltersResponseSchema>;

export const adminVenueFilterControlSchema = z.object({
  key: z.string().trim().min(1).max(120),
  label: z.string().trim().min(1).max(120),
  kind: z.enum(['CITY', 'SIDEBAR_GROUP', 'QUICK_FILTER']),
  sourceGroup: z.string().trim().min(1).max(80).nullable(),
  sourceValue: z.string().trim().min(1).max(120).nullable(),
  sortOrder: z.number().int().min(0).max(100),
  isVisible: z.boolean(),
  isActive: z.boolean(),
});
export type AdminVenueFilterControl = z.infer<typeof adminVenueFilterControlSchema>;

export const adminVenueFilterControlsResponseSchema = z.object({
  items: z.array(adminVenueFilterControlSchema),
});
export type AdminVenueFilterControlsResponse = z.infer<
  typeof adminVenueFilterControlsResponseSchema
>;

export const adminVenueFilterControlsUpdateSchema = z.object({
  items: z.array(
    z.object({
      key: z.string().trim().min(1).max(120),
      sortOrder: z.number().int().min(0).max(100),
      isVisible: z.boolean(),
      isActive: z.boolean(),
    }),
  ),
});
export type AdminVenueFilterControlsUpdate = z.infer<
  typeof adminVenueFilterControlsUpdateSchema
>;

export const adminVenueFilterListQuerySchema = paginationSchema.extend({
  q: z.string().trim().min(1).optional(),
  group: venueFilterGroupSchema.optional(),
  includeInactive: z.coerce.boolean().default(true),
  sort: z.enum(['sort_order', 'label_asc', 'recent']).default('sort_order'),
});
export type AdminVenueFilterListQuery = z.infer<typeof adminVenueFilterListQuerySchema>;

export const adminVenueFilterCreateSchema = z.object({
  group: venueFilterGroupSchema,
  label: filterLabelSchema,
  value: filterValueSchema,
  // Preprocess empty strings to undefined so RHF doesn't fail .min(1) on blank optional fields.
  icon: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().min(1).max(80).optional()),
  parentLabel: z.preprocess((v) => (v === '' ? undefined : v), z.string().trim().min(1).max(120).optional()),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});
export type AdminVenueFilterCreate = z.infer<typeof adminVenueFilterCreateSchema>;

export const adminVenueFilterUpdateSchema = adminVenueFilterCreateSchema.partial();
export type AdminVenueFilterUpdate = z.infer<typeof adminVenueFilterUpdateSchema>;
