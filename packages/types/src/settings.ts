// Developed by Builtify.

import { z } from 'zod';

import { mobileSchema, publicCountryCodeSchema, uuidSchema } from './common';

export const gtmContainerIdSchema = z
  .string()
  .trim()
  .regex(/^GTM-[A-Z0-9]{4,}$/, 'Use a Google Tag Manager container ID such as GTM-XXXXXXX.')
  .nullable();

export const ga4MeasurementIdSchema = z
  .string()
  .trim()
  .regex(/^G-[A-Z0-9]{6,}$/, 'Use a GA4 measurement ID such as G-XXXXXXXXXX.')
  .nullable();

export const metaPixelIdSchema = z
  .string()
  .trim()
  .regex(/^\d{8,20}$/, 'Use the numeric Meta Pixel ID.')
  .nullable();

/**
 * Admin settings keys.
 *
 * Tracking, SEO, and operational.* keys are part of Admin Settings V2
 * (ADR-0012). They are non-secret runtime configuration safe to expose via
 * the public settings endpoint. Secrets (DB, AWS, JWT, MSG91, etc.) MUST
 * NEVER be added to this registry.
 */
export const adminSettingKeySchema = z.enum([
  // Homepage / public-website behaviour
  'home.ownerSectionVisible',
  // Homepage reels section display
  'reels.sectionVisible',
  'reels.sectionTitle',
  'reels.sectionSubtitle',
  // Public website API source (empty/null = this VOMP API)
  'website.apiBaseUrl',
  // Lead routing
  'enquiry.teamWhatsApp',
  // Support contact (shown publicly in footer, etc.)
  'support.phone',
  'support.email',
  'support.address',
  'support.whatsappMessage',
  // Campaign / ad landing URLs managed by ops
  'campaign.instagramUrl',
  'campaign.facebookUrl',
  'campaign.googleAdsUrl',
  'campaign.youtubeUrl',
  'campaign.linkedinUrl',
  // Tracking & analytics (Meta Pixel direct-first per ADR-0012)
  'tracking.gtm.enabled',
  'tracking.gtm.containerId',
  'tracking.ga4.enabled',
  'tracking.ga4.measurementId',
  'tracking.metaPixel.enabled',
  'tracking.metaPixel.pixelId',
  'tracking.events.pageView',
  'tracking.events.lead',
  'tracking.events.subscribe',
  'tracking.events.venueView',
  'tracking.events.search',
  // SEO foundation
  'seo.googleSiteVerification',
  // Operational controls
  'operational.leadCaptureEnabled',
  'operational.enquiryEmailsEnabled',
]);
export type AdminSettingKey = z.infer<typeof adminSettingKeySchema>;

export const adminSettingValueSchema = z.union([z.string(), z.boolean(), z.null()]);
export type AdminSettingValue = z.infer<typeof adminSettingValueSchema>;

export const adminSettingTypeSchema = z.enum(['boolean', 'string']);
export type AdminSettingType = z.infer<typeof adminSettingTypeSchema>;

export const adminSettingEntrySchema = z.object({
  key: adminSettingKeySchema,
  label: z.string(),
  description: z.string(),
  group: z.string(),
  type: adminSettingTypeSchema,
  public: z.boolean(),
  value: adminSettingValueSchema,
});
export type AdminSettingEntry = z.infer<typeof adminSettingEntrySchema>;

export const adminSettingsResponseSchema = z.object({
  items: z.array(adminSettingEntrySchema),
});
export type AdminSettingsResponse = z.infer<typeof adminSettingsResponseSchema>;

export const adminSettingsUpdateItemSchema = z.object({
  key: adminSettingKeySchema,
  value: adminSettingValueSchema,
});
export type AdminSettingsUpdateItem = z.infer<typeof adminSettingsUpdateItemSchema>;

export const adminSettingsUpdateSchema = z.object({
  items: z.array(adminSettingsUpdateItemSchema).min(1),
});
export type AdminSettingsUpdate = z.infer<typeof adminSettingsUpdateSchema>;

export const publicTrackingEventTogglesSchema = z.object({
  pageView: z.boolean(),
  lead: z.boolean(),
  subscribe: z.boolean(),
  venueView: z.boolean(),
  search: z.boolean(),
});
export type PublicTrackingEventToggles = z.infer<typeof publicTrackingEventTogglesSchema>;

export const publicTrackingSettingsSchema = z.object({
  gtmEnabled: z.boolean(),
  gtmContainerId: gtmContainerIdSchema,
  ga4Enabled: z.boolean(),
  ga4MeasurementId: ga4MeasurementIdSchema,
  metaPixelEnabled: z.boolean(),
  metaPixelId: metaPixelIdSchema,
  events: publicTrackingEventTogglesSchema,
});
export type PublicTrackingSettings = z.infer<typeof publicTrackingSettingsSchema>;

export const publicSeoSettingsSchema = z.object({
  googleSiteVerification: z.string().nullable(),
});
export type PublicSeoSettings = z.infer<typeof publicSeoSettingsSchema>;

export const publicReelsSettingsSchema = z.object({
  sectionVisible: z.boolean(),
  sectionTitle: z.string().nullable(),
  sectionSubtitle: z.string().nullable(),
});
export type PublicReelsSettings = z.infer<typeof publicReelsSettingsSchema>;

export const footerPopularCitySchema = z.object({
  id: uuidSchema,
  cityId: uuidSchema,
  cityName: z.string().trim().min(2).max(120),
  countryCode: publicCountryCodeSchema,
  sortOrder: z.number().int().min(0).max(20),
});
export type FooterPopularCity = z.infer<typeof footerPopularCitySchema>;

export const footerPopularCitiesResponseSchema = z.object({
  items: z.array(footerPopularCitySchema),
});
export type FooterPopularCitiesResponse = z.infer<typeof footerPopularCitiesResponseSchema>;

export const footerPopularCitiesUpdateSchema = z.object({
  cityIds: z.array(uuidSchema).max(10),
});
export type FooterPopularCitiesUpdate = z.infer<typeof footerPopularCitiesUpdateSchema>;

export const MAX_ACTIVE_CONTACT_OFFICES = 4;

const officeTitleSchema = z.string().trim().min(2).max(120);
const officeTypeLabelSchema = z.string().trim().min(2).max(60);
const officeCitySchema = z.string().trim().min(2).max(120);
const officeStateSchema = z.string().trim().min(2).max(120);
const officePostalCodeSchema = z.string().trim().min(3).max(16);
const officeCountrySchema = z.string().trim().min(2).max(120);
const officeAddressLine1Schema = z.string().trim().min(4).max(320);
const officeAddressLine2Schema = z.string().trim().min(2).max(180);
const officeDescriptionSchema = z.string().trim().min(8).max(240);
const optionalOfficePhoneSchema = z.preprocess((value) => {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return value;

  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}, mobileSchema.nullable());
const optionalOfficeText = (schema: z.ZodString) =>
  z.preprocess((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') return value;

    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }, schema.nullable());

export const contactOfficeSchema = z.object({
  id: uuidSchema,
  countryCode: publicCountryCodeSchema.nullable(),
  title: officeTitleSchema,
  officeTypeLabel: officeTypeLabelSchema.nullable(),
  description: officeDescriptionSchema.nullable(),
  addressLine1: officeAddressLine1Schema,
  addressLine2: officeAddressLine2Schema.nullable(),
  city: officeCitySchema,
  state: officeStateSchema.nullable(),
  postalCode: officePostalCodeSchema.nullable(),
  country: officeCountrySchema,
  phone: optionalOfficePhoneSchema,
  mapUrl: z.string().trim().url().max(500).nullable(),
  sortOrder: z.number().int().min(0).max(50),
  isFeatured: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ContactOffice = z.infer<typeof contactOfficeSchema>;

export const publicCountryOptionSchema = z.object({
  countryCode: publicCountryCodeSchema,
  name: z.string().trim().min(2).max(120),
  routePrefix: z.string(),
  isDefault: z.boolean(),
  flagIconUrl: z.string().url().nullable(),
});
export type PublicCountryOption = z.infer<typeof publicCountryOptionSchema>;

export const publicSettingsQuerySchema = z.object({
  countryCode: publicCountryCodeSchema.optional(),
});
export type PublicSettingsQuery = z.infer<typeof publicSettingsQuerySchema>;

export const contactOfficesResponseSchema = z.object({
  items: z.array(contactOfficeSchema),
});
export type ContactOfficesResponse = z.infer<typeof contactOfficesResponseSchema>;

export const contactOfficeCreateSchema = z.object({
  title: officeTitleSchema,
  officeTypeLabel: optionalOfficeText(officeTypeLabelSchema).default(null),
  description: optionalOfficeText(officeDescriptionSchema).default(null),
  addressLine1: officeAddressLine1Schema,
  addressLine2: optionalOfficeText(officeAddressLine2Schema).default(null),
  city: officeCitySchema,
  state: optionalOfficeText(officeStateSchema).default(null),
  postalCode: optionalOfficeText(officePostalCodeSchema).default(null),
  country: officeCountrySchema,
  phone: optionalOfficePhoneSchema.default(null),
  mapUrl: z.string().trim().url().max(500).nullable().optional(),
  sortOrder: z.number().int().min(0).max(50).default(0),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export type ContactOfficeCreate = z.infer<typeof contactOfficeCreateSchema>;

export const contactOfficeUpdateSchema = contactOfficeCreateSchema.partial();
export type ContactOfficeUpdate = z.infer<typeof contactOfficeUpdateSchema>;

export const publicSettingsSchema = z.object({
  countryCode: publicCountryCodeSchema,
  homeOwnerSectionVisible: z.boolean(),
  reels: publicReelsSettingsSchema,
  supportPhone: z.string().nullable(),
  supportEmail: z.string().nullable(),
  supportAddress: z.string().nullable(),
  supportWhatsAppMessage: z.string().nullable(),
  enabledCountries: z.array(publicCountryOptionSchema),
  tracking: publicTrackingSettingsSchema,
  seo: publicSeoSettingsSchema,
  leadCaptureEnabled: z.boolean(),
  popularCities: z.array(footerPopularCitySchema),
  offices: z.array(contactOfficeSchema),
});
export type PublicSettings = z.infer<typeof publicSettingsSchema>;

/**
 * Runtime API-source config for the public website (served by the new VOMP
 * API as the control plane). When the admin has not chosen a custom/legacy
 * source, `apiBaseUrl` resolves to this VOMP API's own public URL.
 */
export const publicWebConfigSchema = z.object({
  apiBaseUrl: z.string().url(),
  configuredApiBaseUrl: z.string().url().nullable(),
  source: z.enum(['default', 'custom']),
});
export type PublicWebConfig = z.infer<typeof publicWebConfigSchema>;

/**
 * Admin-only view of which infrastructure integrations are currently
 * configured on the API host. Only booleans are exposed — secret values
 * are NEVER serialised. Used by the Settings page to surface a clear
 * environment readiness panel without revealing mail tokens, MSG91 tokens,
 * or JWT secrets.
 */
export const adminEnvironmentStatusSchema = z.object({
  storage: z.object({
    configured: z.boolean(),
    provider: z.enum(['s3', 'local']).nullable(),
    publicBaseUrlConfigured: z.boolean(),
  }),
  messaging: z.object({
    mailDriver: z.enum(['auto', 'console', 'zeptomail']),
    zeptomailConfigured: z.boolean(),
    fromConfigured: z.boolean(),
    replyToConfigured: z.boolean(),
    adminAlertsConfigured: z.boolean(),
    msg91Configured: z.boolean(),
    senderIdConfigured: z.boolean(),
    otpTemplateConfigured: z.boolean(),
  }),
  auth: z.object({
    accessSecretConfigured: z.boolean(),
    refreshSecretConfigured: z.boolean(),
  }),
  tracking: z.object({
    ipSaltConfigured: z.boolean(),
  }),
  nodeEnv: z.enum(['development', 'test', 'production']),
});
export type AdminEnvironmentStatus = z.infer<typeof adminEnvironmentStatusSchema>;

export const adminSqlRunnerModeSchema = z.enum(['preview', 'execute']);
export type AdminSqlRunnerMode = z.infer<typeof adminSqlRunnerModeSchema>;

export const adminSqlRunnerRequestSchema = z.object({
  sql: z.string().trim().min(1, 'Enter a SQL statement.').max(20_000, 'Keep SQL under 20,000 characters.'),
  mode: adminSqlRunnerModeSchema.default('preview'),
  confirmationPhrase: z.string().trim().max(200).nullable().optional(),
});
export type AdminSqlRunnerRequest = z.infer<typeof adminSqlRunnerRequestSchema>;

export const adminSqlRunnerStatusSchema = z.object({
  enabled: z.boolean(),
  allowedStatements: z.array(z.string()),
  confirmationPhrase: z.string(),
  maxPreviewRows: z.number().int().positive(),
  statementTimeoutMs: z.number().int().positive(),
  lockTimeoutMs: z.number().int().positive(),
});
export type AdminSqlRunnerStatus = z.infer<typeof adminSqlRunnerStatusSchema>;

export const adminSqlRunnerCellSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export type AdminSqlRunnerCell = z.infer<typeof adminSqlRunnerCellSchema>;

export const adminSqlRunnerRowSchema = z.record(adminSqlRunnerCellSchema);
export type AdminSqlRunnerRow = z.infer<typeof adminSqlRunnerRowSchema>;

export const adminSqlRunnerResponseSchema = z.object({
  mode: adminSqlRunnerModeSchema,
  statementType: z.enum(['read', 'write']),
  statementKeyword: z.string(),
  writeQuery: z.boolean(),
  committed: z.boolean(),
  rowCount: z.number().int().nullable(),
  columns: z.array(z.string()),
  rows: z.array(adminSqlRunnerRowSchema),
  truncated: z.boolean(),
  durationMs: z.number().int().nonnegative(),
  summary: z.string(),
  notices: z.array(z.string()),
});
export type AdminSqlRunnerResponse = z.infer<typeof adminSqlRunnerResponseSchema>;
