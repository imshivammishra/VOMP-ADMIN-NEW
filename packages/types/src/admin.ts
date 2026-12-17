// Developed by Builtify.

/**
 * Admin-only schemas. Public site MUST NOT consume these.
 */
import { z } from 'zod';

import { paginationSchema, uuidSchema } from './common';
import {
  eventTypeSchema,
  venueDetailSchema,
  venueStatusSchema,
  venueSummarySchema,
} from './venues';

// ───── venues ──────────────────────────────────────────────────────────────

export const adminVenueListQuerySchema = paginationSchema.extend({
  q: z.string().min(1).optional(),
  status: venueStatusSchema.optional(),
  city: z.string().min(1).optional(),
  isPartner: z.coerce.boolean().optional(),
  showOnHome: z.coerce.boolean().optional(),
  sort: z.enum(['recent', 'name_asc', 'name_desc']).default('recent'),
});
export type AdminVenueListQuery = z.infer<typeof adminVenueListQuerySchema>;

export const adminVenueSummarySchema = venueSummarySchema.extend({
  countryName: z.string().min(2).max(120),
  stateName: z.string().min(2).max(120),
  priceDisplay: z.string(),
  status: venueStatusSchema,
  showOnHome: z.boolean(),
  homeSortOrder: z.number().int().nullable(),
  updatedAt: z.string().datetime(),
});
export type AdminVenueSummary = z.infer<typeof adminVenueSummarySchema>;

export const adminVenueDetailSchema = venueDetailSchema.extend({
  locationCountryId: uuidSchema,
  locationStateId: uuidSchema,
  locationCityId: uuidSchema,
  locationLocalityId: uuidSchema.nullable(),
  postalCode: z.string().min(3).max(16).nullable(),
  countryName: z.string().min(2).max(120),
  stateName: z.string().min(2).max(120),
  priceDisplay: z.string(),
  status: venueStatusSchema,
  showOnHome: z.boolean(),
  homeSortOrder: z.number().int().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  spaces: z.array(z.lazy(() => adminVenueSpaceSchema)).default([]),
});
export type AdminVenueDetail = z.infer<typeof adminVenueDetailSchema>;

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const homeSortOrderSchema = z.coerce.number().int().min(0).max(1000);

export const adminVenueSpaceKindSchema = z.enum([
  'INDOOR',
  'OUTDOOR',
  'POOLSIDE',
  'TERRACE',
  'LAWN',
  'OTHER',
]);
export type AdminVenueSpaceKind = z.infer<typeof adminVenueSpaceKindSchema>;

export const adminVenueSpaceInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  kind: adminVenueSpaceKindSchema,
  capacitySeating: z.coerce.number().int().min(1).nullable().optional(),
  capacityFloating: z.coerce.number().int().min(1).nullable().optional(),
  minCapacity: z.coerce.number().int().min(1).nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
  isActive: z.boolean().optional(),
});
export type AdminVenueSpaceInput = z.infer<typeof adminVenueSpaceInputSchema>;

export const adminVenueSpaceSchema = z.object({
  id: uuidSchema,
  name: z.string(),
  kind: adminVenueSpaceKindSchema,
  capacitySeating: z.number().int().nullable(),
  capacityFloating: z.number().int().nullable(),
  minCapacity: z.number().int().nullable(),
  description: z.string().nullable(),
  sortOrder: z.number().int(),
  isActive: z.boolean(),
});
export type AdminVenueSpace = z.infer<typeof adminVenueSpaceSchema>;

export const adminVenueCreateSchema = z.object({
  slug: z
    .string()
    .min(3)
    .max(160)
    .regex(slugRegex, 'Slug must be lowercase letters, digits, and hyphens'),
  name: z.string().min(2).max(200),
  description: z.string().min(10).max(5000),
  summary: z.string().max(500).optional(),
  eventTypes: z.array(eventTypeSchema).min(1),
  capacityMin: z.coerce.number().int().min(1).max(100000),
  capacityMax: z.coerce.number().int().min(1).max(100000),
  priceDisplay: z.string().min(1).max(80),
  locationCountryId: uuidSchema,
  locationStateId: uuidSchema,
  locationCityId: uuidSchema,
  locationLocalityId: uuidSchema.optional(),
  postalCode: z.string().trim().min(3).max(16),
  venueType: z.string().max(120).optional(),
  rating: z.coerce.number().min(0).max(5).optional(),
  reviewLabel: z.string().max(120).optional(),
  rooms: z.string().max(120).optional(),
  parking: z.string().max(160).optional(),
  foodPreference: z.string().max(120).optional(),
  venueAreas: z.array(z.string().min(1).max(120)).default([]),
  facilities: z.array(z.string().min(1).max(120)).default([]),
  tags: z.array(z.string().min(1).max(80)).default([]),
  badges: z.array(z.string().min(1).max(80)).default([]),
  isPartner: z.boolean().default(false),
  showOnHome: z.boolean().default(false),
  homeSortOrder: homeSortOrderSchema.optional(),
  coverImageUrl: z.string().url().optional(),
  galleryImageUrls: z.array(z.string().url()).default([]),
  addressLine: z.string().min(5).max(300),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  amenities: z.array(z.string().min(1).max(80)).default([]),
  policies: z.string().max(5000).optional(),
  status: venueStatusSchema.default('DRAFT'),
  spaces: z.array(adminVenueSpaceInputSchema).optional(),
});
export type AdminVenueCreate = z.infer<typeof adminVenueCreateSchema>;

export const adminVenueUpdateSchema = adminVenueCreateSchema.partial().extend({
  homeSortOrder: z.union([z.null(), homeSortOrderSchema]).optional(),
  locationLocalityId: z.union([z.null(), uuidSchema]).optional(),
});
export type AdminVenueUpdate = z.infer<typeof adminVenueUpdateSchema>;

const venueImportCsvContentSchema = z.string().min(1).max(5_000_000);

export const adminVenueImportPreviewRequestSchema = z.object({
  csvFileName: z.string().trim().min(1).max(255),
  csvContent: venueImportCsvContentSchema,
});
export type AdminVenueImportPreviewRequest = z.infer<typeof adminVenueImportPreviewRequestSchema>;

export const adminVenueImportSpaceKindSchema = adminVenueSpaceKindSchema;
export type AdminVenueImportSpaceKind = z.infer<typeof adminVenueImportSpaceKindSchema>;

export const adminVenueImportSpaceSchema = z.object({
  name: z.string().min(1).max(160),
  kind: adminVenueImportSpaceKindSchema,
  capacitySeating: z.number().int().min(1).nullable(),
  capacityFloating: z.number().int().min(1).nullable(),
  minCapacity: z.number().int().min(1).nullable(),
  description: z.string().max(500).nullable(),
});
export type AdminVenueImportSpace = z.infer<typeof adminVenueImportSpaceSchema>;

export const adminVenueImportCandidateSchema = z.object({
  rowNumber: z.number().int().min(2),
  slug: z.string().min(3).max(160),
  name: z.string().min(2).max(200),
  city: z.string().min(1).max(80),
  state: z.string().min(1).max(120),
  locality: z.string().max(160).nullable(),
  venueType: z.string().max(120).nullable(),
  capacityMin: z.number().int().min(1),
  capacityMax: z.number().int().min(1),
  isPartner: z.boolean(),
  badges: z.array(z.string().min(1).max(80)),
  tags: z.array(z.string().min(1).max(80)),
  summary: z.string().min(1).max(500),
  description: z.string().min(1).max(8000),
  addressLine: z.string().min(1).max(300),
  rooms: z.string().max(120).nullable(),
  parking: z.string().max(160).nullable(),
  rating: z.number().min(0).max(5).nullable(),
  reviewLabel: z.string().max(120).nullable(),
  amenities: z.array(z.string().min(1).max(160)),
  facilities: z.array(z.string().min(1).max(160)),
  venueAreas: z.array(z.string().min(1).max(120)),
  spaces: z.array(adminVenueImportSpaceSchema),
  policies: z.string().max(5000).nullable(),
  status: venueStatusSchema,
});
export type AdminVenueImportCandidate = z.infer<typeof adminVenueImportCandidateSchema>;

export const adminVenueImportSkipReasonSchema = z.enum([
  'scrape-failed',
  'listing-page-row',
  'missing-required-fields',
  'duplicate-of-prepared-row',
  'duplicate-of-skipped-row',
]);
export type AdminVenueImportSkipReason = z.infer<typeof adminVenueImportSkipReasonSchema>;

export const adminVenueImportSkippedRowSchema = z.object({
  rowNumber: z.number().int().min(2),
  venueName: z.string().min(1).max(200),
  reason: adminVenueImportSkipReasonSchema,
  detail: z.string().max(500).optional(),
  duplicateOfRowNumber: z.number().int().min(2).optional(),
});
export type AdminVenueImportSkippedRow = z.infer<typeof adminVenueImportSkippedRowSchema>;

export const adminVenueImportPreviewResponseSchema = z.object({
  csvFileName: z.string().min(1).max(255),
  totalRows: z.number().int().min(0),
  preparedCount: z.number().int().min(0),
  skippedCount: z.number().int().min(0),
  imageImportEnabled: z.literal(false),
  candidates: z.array(adminVenueImportCandidateSchema),
  skippedRows: z.array(adminVenueImportSkippedRowSchema),
});
export type AdminVenueImportPreviewResponse = z.infer<typeof adminVenueImportPreviewResponseSchema>;

export const adminVenueImportCommitRequestSchema = adminVenueImportPreviewRequestSchema.extend({
  selectedRowNumbers: z.array(z.number().int().min(2)).min(1),
  publish: z.boolean().default(false),
});
export type AdminVenueImportCommitRequest = z.infer<typeof adminVenueImportCommitRequestSchema>;

export const adminVenueImportCommitResultSchema = z.object({
  csvFileName: z.string().min(1).max(255),
  importedCount: z.number().int().min(0),
  createdCount: z.number().int().min(0),
  updatedCount: z.number().int().min(0),
  skippedCount: z.number().int().min(0),
  imageImportEnabled: z.literal(false),
});
export type AdminVenueImportCommitResult = z.infer<typeof adminVenueImportCommitResultSchema>;

export const adminVenueBulkActionSchema = z.enum([
  'publish',
  'move_to_draft',
  'archive',
  'mark_partner',
  'remove_partner',
  'feature_on_home',
  'remove_from_home',
  'delete',
]);
export type AdminVenueBulkAction = z.infer<typeof adminVenueBulkActionSchema>;

export const adminVenueBulkActionRequestSchema = z.object({
  ids: z.array(uuidSchema).min(1).max(200),
  action: adminVenueBulkActionSchema,
});
export type AdminVenueBulkActionRequest = z.infer<typeof adminVenueBulkActionRequestSchema>;

export const adminVenueBulkActionResultSchema = z.object({
  action: adminVenueBulkActionSchema,
  updatedCount: z.number().int().min(0),
});
export type AdminVenueBulkActionResult = z.infer<typeof adminVenueBulkActionResultSchema>;

// ───── audit log ───────────────────────────────────────────────────────────

export const adminAuditLogQuerySchema = paginationSchema.extend({
  action: z.string().min(1).optional(),
  actorId: uuidSchema.optional(),
  entityType: z.string().min(1).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
export type AdminAuditLogQuery = z.infer<typeof adminAuditLogQuerySchema>;

export const auditLogEntrySchema = z.object({
  id: uuidSchema,
  action: z.string(),
  actorId: uuidSchema.nullable(),
  actorName: z.string().nullable(),
  entityType: z.string().nullable(),
  entityId: z.string().nullable(),
  ipAddress: z.string().nullable(),
  statusCode: z.number().int(),
  createdAt: z.string().datetime(),
});
export type AuditLogEntry = z.infer<typeof auditLogEntrySchema>;

// ───── dashboard ───────────────────────────────────────────────────────────

export const adminDashboardSchema = z.object({
  totalVenues: z.number().int(),
  publishedVenues: z.number().int(),
  newEnquiries: z.number().int(),
  qualifiedLeads: z.number().int(),
  recentActivity: z.array(
    z.object({
      id: uuidSchema,
      action: z.string(),
      createdAt: z.string().datetime(),
      actorName: z.string().nullable(),
    }),
  ),
});
export type AdminDashboard = z.infer<typeof adminDashboardSchema>;
