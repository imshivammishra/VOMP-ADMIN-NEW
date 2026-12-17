// Developed by Builtify.

import { z } from 'zod';

import {
  paginatedSchema,
  paginationSchema,
  publicCountryCodeSchema,
  uuidSchema,
} from './common';

export const locationStatusSchema = z.enum(['ACTIVE', 'ARCHIVED']);
export type LocationStatus = z.infer<typeof locationStatusSchema>;

const locationNameSchema = z.string().trim().min(2).max(120);
const locationSlugSchema = z.string().min(1).max(180);
const locationCodeSchema = z.string().trim().min(2).max(12);
const postalCodeSchema = z.string().trim().min(3).max(16);

export const adminLocationCountrySchema = z.object({
  id: uuidSchema,
  code: z.string().min(2).max(12),
  name: z.string().min(2).max(120),
  slug: locationSlugSchema,
  flagMediaId: uuidSchema.nullable(),
  flagIconUrl: z.string().url().nullable(),
  status: locationStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AdminLocationCountry = z.infer<typeof adminLocationCountrySchema>;

export const adminLocationStateSchema = z.object({
  id: uuidSchema,
  countryId: uuidSchema,
  countryName: z.string().min(2).max(120),
  code: z.string().min(2).max(12).nullable(),
  name: z.string().min(2).max(120),
  slug: locationSlugSchema,
  status: locationStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AdminLocationState = z.infer<typeof adminLocationStateSchema>;

export const adminLocationCitySchema = z.object({
  id: uuidSchema,
  countryId: uuidSchema,
  countryName: z.string().min(2).max(120),
  stateId: uuidSchema,
  stateName: z.string().min(2).max(120),
  name: z.string().min(2).max(120),
  slug: locationSlugSchema,
  status: locationStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AdminLocationCity = z.infer<typeof adminLocationCitySchema>;

export const adminLocationLocalitySchema = z.object({
  id: uuidSchema,
  countryId: uuidSchema,
  countryName: z.string().min(2).max(120),
  stateId: uuidSchema,
  stateName: z.string().min(2).max(120),
  cityId: uuidSchema,
  cityName: z.string().min(2).max(120),
  name: z.string().min(2).max(160),
  slug: locationSlugSchema,
  postalCode: z.string().min(3).max(16).nullable(),
  status: locationStatusSchema,
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AdminLocationLocality = z.infer<typeof adminLocationLocalitySchema>;

export const adminLocationCountryListQuerySchema = paginationSchema.extend({
  q: z.string().trim().min(1).optional(),
  status: locationStatusSchema.optional(),
});
export type AdminLocationCountryListQuery = z.infer<typeof adminLocationCountryListQuerySchema>;

export const adminLocationStateListQuerySchema = paginationSchema.extend({
  q: z.string().trim().min(1).optional(),
  status: locationStatusSchema.optional(),
  countryId: uuidSchema.optional(),
});
export type AdminLocationStateListQuery = z.infer<typeof adminLocationStateListQuerySchema>;

export const adminLocationCityListQuerySchema = paginationSchema.extend({
  q: z.string().trim().min(1).optional(),
  status: locationStatusSchema.optional(),
  countryId: uuidSchema.optional(),
  stateId: uuidSchema.optional(),
});
export type AdminLocationCityListQuery = z.infer<typeof adminLocationCityListQuerySchema>;

export const adminLocationLocalityListQuerySchema = paginationSchema.extend({
  q: z.string().trim().min(1).optional(),
  status: locationStatusSchema.optional(),
  countryId: uuidSchema.optional(),
  stateId: uuidSchema.optional(),
  cityId: uuidSchema.optional(),
});
export type AdminLocationLocalityListQuery = z.infer<typeof adminLocationLocalityListQuerySchema>;

export const adminLocationOptionSchema = z.object({
  id: uuidSchema,
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(12).nullable().optional(),
  postalCode: z.string().min(3).max(16).nullable().optional(),
});
export type AdminLocationOption = z.infer<typeof adminLocationOptionSchema>;

export const adminLocationOptionsQuerySchema = z.object({
  countryId: uuidSchema.optional(),
  stateId: uuidSchema.optional(),
  cityId: uuidSchema.optional(),
  postalCode: postalCodeSchema.optional(),
  includeArchived: z.coerce.boolean().default(false),
});
export type AdminLocationOptionsQuery = z.infer<typeof adminLocationOptionsQuerySchema>;

export const adminLocationOptionsResponseSchema = z.object({
  defaultCountryId: uuidSchema.nullable(),
  countries: z.array(adminLocationOptionSchema),
  states: z.array(adminLocationOptionSchema),
  cities: z.array(adminLocationOptionSchema),
  localities: z.array(adminLocationOptionSchema),
});
export type AdminLocationOptionsResponse = z.infer<typeof adminLocationOptionsResponseSchema>;

export const adminFrontendLocationModalConfigSchema = z.object({
  items: z.array(
    z.object({
      cityId: uuidSchema,
      cityName: z.string().min(2).max(120),
      countryId: uuidSchema,
      countryCode: publicCountryCodeSchema,
      countryName: z.string().min(2).max(120),
      sortOrder: z.number().int().min(0).max(9),
      iconMediaId: uuidSchema.nullable(),
      iconUrl: z.string().url().nullable(),
    }),
  ),
});
export type AdminFrontendLocationModalConfig = z.infer<
  typeof adminFrontendLocationModalConfigSchema
>;

export const adminFrontendLocationModalConfigUpdateSchema = z.object({
  countryId: uuidSchema,
  items: z
    .array(
      z.object({
        cityId: uuidSchema,
        iconMediaId: uuidSchema.nullable().optional(),
      }),
    )
    .max(10),
});
export type AdminFrontendLocationModalConfigUpdate = z.infer<
  typeof adminFrontendLocationModalConfigUpdateSchema
>;

export const publicLocationModalCitySchema = z.object({
  cityId: uuidSchema,
  cityName: z.string().min(2).max(120),
  countryCode: publicCountryCodeSchema,
  iconUrl: z.string().url().nullable(),
  sortOrder: z.number().int().min(0).max(20).optional(),
});
export type PublicLocationModalCity = z.infer<typeof publicLocationModalCitySchema>;

export const publicLocationModalCitiesResponseSchema = z.object({
  items: z.array(publicLocationModalCitySchema),
});
export type PublicLocationModalCitiesResponse = z.infer<
  typeof publicLocationModalCitiesResponseSchema
>;

export const publicLocationCitiesQuerySchema = z.object({
  countryCode: publicCountryCodeSchema.optional(),
});
export type PublicLocationCitiesQuery = z.infer<typeof publicLocationCitiesQuerySchema>;

export const publicLocationCitySearchQuerySchema = z.object({
  q: z.string().trim().default(''),
  countryCode: publicCountryCodeSchema.optional(),
});
export type PublicLocationCitySearchQuery = z.infer<
  typeof publicLocationCitySearchQuerySchema
>;

export const adminLocationCountryCreateSchema = z.object({
  code: locationCodeSchema,
  name: locationNameSchema,
  flagMediaId: uuidSchema.nullable().optional(),
  status: locationStatusSchema.default('ACTIVE'),
});
export type AdminLocationCountryCreate = z.infer<typeof adminLocationCountryCreateSchema>;

export const adminLocationCountryUpdateSchema = adminLocationCountryCreateSchema.partial();
export type AdminLocationCountryUpdate = z.infer<typeof adminLocationCountryUpdateSchema>;

export const adminLocationStateCreateSchema = z.object({
  countryId: uuidSchema,
  code: locationCodeSchema.optional(),
  name: locationNameSchema,
  status: locationStatusSchema.default('ACTIVE'),
});
export type AdminLocationStateCreate = z.infer<typeof adminLocationStateCreateSchema>;

export const adminLocationStateUpdateSchema = adminLocationStateCreateSchema.partial();
export type AdminLocationStateUpdate = z.infer<typeof adminLocationStateUpdateSchema>;

export const adminLocationCityCreateSchema = z.object({
  stateId: uuidSchema,
  name: locationNameSchema,
  status: locationStatusSchema.default('ACTIVE'),
});
export type AdminLocationCityCreate = z.infer<typeof adminLocationCityCreateSchema>;

export const adminLocationCityUpdateSchema = adminLocationCityCreateSchema.partial();
export type AdminLocationCityUpdate = z.infer<typeof adminLocationCityUpdateSchema>;

// Locality create — postalCode is required when creating an ACTIVE locality
// because LocationsService.resolveVenueSelection matches on postal code.
// Archived localities may omit it so historical records can be cleaned up.
const adminLocationLocalityBaseSchema = z.object({
  cityId: uuidSchema,
  name: z.string().trim().min(2).max(160),
  postalCode: postalCodeSchema.optional(),
  status: locationStatusSchema.default('ACTIVE'),
});

export const adminLocationLocalityCreateSchema = adminLocationLocalityBaseSchema.superRefine(
  (data, ctx) => {
    if (data.status === 'ACTIVE' && !data.postalCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['postalCode'],
        message: 'Postal code is required for active localities',
      });
    }
  },
);
export type AdminLocationLocalityCreate = z.infer<typeof adminLocationLocalityCreateSchema>;

export const adminLocationLocalityUpdateSchema = adminLocationLocalityBaseSchema.partial();
export type AdminLocationLocalityUpdate = z.infer<typeof adminLocationLocalityUpdateSchema>;

export const adminLocationCountryListResponseSchema = paginatedSchema(adminLocationCountrySchema);
export type AdminLocationCountryListResponse = z.infer<typeof adminLocationCountryListResponseSchema>;

export const adminLocationStateListResponseSchema = paginatedSchema(adminLocationStateSchema);
export type AdminLocationStateListResponse = z.infer<typeof adminLocationStateListResponseSchema>;

export const adminLocationCityListResponseSchema = paginatedSchema(adminLocationCitySchema);
export type AdminLocationCityListResponse = z.infer<typeof adminLocationCityListResponseSchema>;

export const adminLocationLocalityListResponseSchema = paginatedSchema(adminLocationLocalitySchema);
export type AdminLocationLocalityListResponse = z.infer<typeof adminLocationLocalityListResponseSchema>;

// ───── public visitor location preference ────────────────────────────────

export const visitorLocationSourceSchema = z.enum(['MANUAL', 'BROWSER_GEOLOCATION', 'SESSION_RESTORE']);
export type VisitorLocationSource = z.infer<typeof visitorLocationSourceSchema>;

export const visitorLocationSessionSchema = z.object({
  sessionId: z.string().min(8).max(64),
  countryCode: publicCountryCodeSchema,
  city: z.string().min(2).max(120),
  // State/region that contains `city`, resolved from the existing location
  // records. Null when the city was typed manually and is not mapped.
  state: z.string().min(1).max(120).nullable(),
  locality: z.string().min(1).max(160).nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
  source: visitorLocationSourceSchema,
  updatedAt: z.string().datetime(),
});
export type VisitorLocationSession = z.infer<typeof visitorLocationSessionSchema>;

export const visitorLocationPreferenceUpsertSchema = z
  .object({
    sessionId: z.string().min(8).max(64),
    countryCode: publicCountryCodeSchema.optional(),
    deviceId: z.string().min(8).max(128).optional(),
    // Optional only for browser geolocation, where the API resolves the
    // nearest supported city from the shared coordinates.
    city: z.string().trim().min(2).max(120).optional(),
    locality: z.string().trim().min(1).max(160).optional(),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    source: visitorLocationSourceSchema.default('MANUAL'),
  })
  .superRefine((value, ctx) => {
    if (value.source === 'BROWSER_GEOLOCATION') {
      if (value.latitude === undefined || value.longitude === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['latitude'],
          message: 'Browser geolocation requires latitude and longitude.',
        });
      }
      return;
    }

    if (!value.city) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['city'],
        message: 'City is required unless sharing browser geolocation.',
      });
    }
  });
export type VisitorLocationPreferenceUpsert = z.infer<
  typeof visitorLocationPreferenceUpsertSchema
>;

export const linkVisitorLocationSessionSchema = z.object({
  sessionId: z.string().min(8).max(64),
});
export type LinkVisitorLocationSession = z.infer<typeof linkVisitorLocationSessionSchema>;
