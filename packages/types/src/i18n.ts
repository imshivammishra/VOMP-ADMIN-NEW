// Developed by Builtify.

import { z } from 'zod';

import { paginationSchema } from './common';

export const localeSchema = z
  .string()
  .min(2)
  .max(10)
  .regex(/^[a-z]{2}(?:-[A-Z]{2})?$/, 'Locale must look like en or en-IN')
  .default('en');
export type Locale = z.infer<typeof localeSchema>;

export const i18nKeySchema = z
  .string()
  .min(3)
  .max(255)
  .regex(/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/, 'Use lowercase keys like p.home.hero.title');
export type I18nKey = z.infer<typeof i18nKeySchema>;

export const publicI18nQuerySchema = z.object({
  locale: localeSchema,
});
export type PublicI18nQuery = z.infer<typeof publicI18nQuerySchema>;

export const translationDictionarySchema = z.record(i18nKeySchema, z.string());
export type TranslationDictionary = z.infer<typeof translationDictionarySchema>;

export const i18nLocaleValueSchema = z.object({
  value: z.string(),
  active: z.boolean(),
});
export type I18nLocaleValue = z.infer<typeof i18nLocaleValueSchema>;

export const i18nKeyTranslationsSchema = z.object({
  key: i18nKeySchema,
  adminLabel: z.string().nullable(),
  translations: z.record(localeSchema, i18nLocaleValueSchema.nullable()),
});
export type I18nKeyTranslations = z.infer<typeof i18nKeyTranslationsSchema>;

export const i18nKeysResponseSchema = z.object({
  keys: z.array(i18nKeyTranslationsSchema),
});
export type I18nKeysResponse = z.infer<typeof i18nKeysResponseSchema>;

export const adminI18nStatusFilterSchema = z.enum(['complete', 'missing', 'inactive']);
export type AdminI18nStatusFilter = z.infer<typeof adminI18nStatusFilterSchema>;

export const adminI18nListQuerySchema = paginationSchema.extend({
  q: z.string().min(1).optional(),
  prefix: z.string().min(1).max(255).optional(),
  status: adminI18nStatusFilterSchema.optional(),
});
export type AdminI18nListQuery = z.infer<typeof adminI18nListQuerySchema>;

export const adminI18nListCountsSchema = z.object({
  complete: z.number().int(),
  missing: z.number().int(),
  inactive: z.number().int(),
});
export type AdminI18nListCounts = z.infer<typeof adminI18nListCountsSchema>;

export const adminI18nListResponseSchema = z.object({
  keys: z.array(i18nKeyTranslationsSchema),
  prefixes: z.array(z.string()),
  counts: adminI18nListCountsSchema,
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
});
export type AdminI18nListResponse = z.infer<typeof adminI18nListResponseSchema>;

export const adminI18nUpdateSchema = z.object({
  adminLabel: z.string().max(255).optional(),
  value: z.string().max(10000),
  active: z.boolean().default(true),
  locale: localeSchema,
});
export type AdminI18nUpdate = z.infer<typeof adminI18nUpdateSchema>;
