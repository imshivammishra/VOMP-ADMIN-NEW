// Developed by Builtify.

import { z } from 'zod';

import { uuidSchema } from './common';

export const campaignPopupVariantSchema = z.enum(['lead', 'shortlist', 'contact']);
export type CampaignPopupVariant = z.infer<typeof campaignPopupVariantSchema>;

export const campaignPlatformSchema = z.enum([
  'instagram',
  'facebook',
  'google_ads',
  'youtube',
  'linkedin',
]);
export type CampaignPlatform = z.infer<typeof campaignPlatformSchema>;

export const campaignMediumSchema = z.enum([
  'paid_social',
  'paid_search',
  'video_ads',
  'display_ads',
]);
export type CampaignMedium = z.infer<typeof campaignMediumSchema>;

/** Where the ad link lands the visitor. */
export const campaignLandingPageSchema = z.enum([
  'home',         // https://venueonmyplate.in/
  'venues',       // /venues  (optionally with ?city=)
  'price_beat',   // /price-beat-challenge
  'venue_detail', // /venue/[slug]
]);
export type CampaignLandingPage = z.infer<typeof campaignLandingPageSchema>;

export const adminCampaignLinkSchema = z.object({
  id: uuidSchema,
  popup: campaignPopupVariantSchema,
  utmSource: campaignPlatformSchema,
  utmMedium: campaignMediumSchema,
  utmCampaign: z.string().min(1).max(160),
  cityId: uuidSchema.nullable(),
  cityName: z.string().min(2).max(120).nullable(),
  url: z.string().url(),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type AdminCampaignLink = z.infer<typeof adminCampaignLinkSchema>;

export const adminCampaignLinkCreateSchema = z.object({
  popup: campaignPopupVariantSchema,
  utmSource: campaignPlatformSchema,
  utmMedium: campaignMediumSchema,
  utmCampaign: z.string().trim().min(1).max(160),
  cityId: uuidSchema.optional(),
  landingPage: campaignLandingPageSchema.default('home'),
  venueSlug: z.string().min(1).max(200).optional(),
});
export type AdminCampaignLinkCreate = z.infer<typeof adminCampaignLinkCreateSchema>;

export const adminCampaignLinkActivationSchema = z.object({
  isActive: z.boolean(),
});
export type AdminCampaignLinkActivation = z.infer<typeof adminCampaignLinkActivationSchema>;

export const adminCampaignLinkListResponseSchema = z.object({
  items: z.array(adminCampaignLinkSchema),
});
export type AdminCampaignLinkListResponse = z.infer<typeof adminCampaignLinkListResponseSchema>;
