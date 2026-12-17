// Developed by Builtify.

import { z } from 'zod';
import { paginationSchema, paginatedSchema } from './common';

// ─── Enums ────────────────────────────────────────────────────────────────────

export const messageChannelSchema = z.enum(['SMS', 'EMAIL', 'WHATSAPP']);
export type MessageChannel = z.infer<typeof messageChannelSchema>;

export const messageCategorySchema = z.enum([
  'OTP',
  'TRANSACTIONAL',
  'MARKETING',
  'PROMOTIONAL',
  'SYSTEM',
]);
export type MessageCategory = z.infer<typeof messageCategorySchema>;

export const messageLogStatusSchema = z.enum([
  'QUEUED',
  'SENT',
  'DELIVERED',
  'FAILED',
  'BOUNCED',
]);
export type MessageLogStatus = z.infer<typeof messageLogStatusSchema>;

// ─── Template variable descriptor ────────────────────────────────────────────

export const messageTemplateVariableSchema = z.object({
  name: z.string().min(1).max(60),
  label: z.string().min(1).max(120).optional(),
  description: z.string().max(255).optional(),
  required: z.boolean().default(true),
  example: z.string().max(200).optional(),
});
export type MessageTemplateVariable = z.infer<typeof messageTemplateVariableSchema>;

// ─── Template schemas ─────────────────────────────────────────────────────────

export const messageTemplateSchema = z.object({
  id: z.string().uuid(),
  key: z.string().min(1).max(120),
  channel: messageChannelSchema,
  category: messageCategorySchema,
  name: z.string().min(1).max(200),
  description: z.string().nullable(),
  subject: z.string().nullable(),
  body: z.string().min(1),
  variables: z.array(messageTemplateVariableSchema).default([]),
  isActive: z.boolean(),
  dltTemplateId: z.string().nullable(),
  msg91FlowId: z.string().nullable(),
  sortOrder: z.number().int(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type MessageTemplate = z.infer<typeof messageTemplateSchema>;

export const adminMessageTemplateListQuerySchema = paginationSchema.extend({
  q: z.string().optional(),
  channel: messageChannelSchema.optional(),
  category: messageCategorySchema.optional(),
  isActive: z
    .string()
    .transform((v) => v === 'true')
    .pipe(z.boolean())
    .optional(),
});
export type AdminMessageTemplateListQuery = z.infer<typeof adminMessageTemplateListQuerySchema>;

export const adminMessageTemplateListResponseSchema = paginatedSchema(messageTemplateSchema);
export type AdminMessageTemplateListResponse = z.infer<
  typeof adminMessageTemplateListResponseSchema
>;

export const adminMessageTemplateCreateSchema = z.object({
  key: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[A-Z0-9_]+$/, 'Key must be UPPER_SNAKE_CASE'),
  channel: messageChannelSchema,
  category: messageCategorySchema,
  name: z.string().min(1).max(200),
  description: z.string().max(2000).optional(),
  subject: z.string().max(300).optional(),
  body: z.string().min(1),
  variables: z.array(messageTemplateVariableSchema).default([]),
  isActive: z.boolean().default(true),
  dltTemplateId: z.string().max(60).optional(),
  msg91FlowId: z.string().max(60).optional(),
  sortOrder: z.number().int().min(0).default(0),
});
export type AdminMessageTemplateCreate = z.infer<typeof adminMessageTemplateCreateSchema>;

export const adminMessageTemplateUpdateSchema = adminMessageTemplateCreateSchema
  .omit({ key: true, channel: true })
  .partial();
export type AdminMessageTemplateUpdate = z.infer<typeof adminMessageTemplateUpdateSchema>;

// ─── Template preview ─────────────────────────────────────────────────────────

export const adminTemplatePreviewSchema = z.object({
  variables: z.record(z.string(), z.string().or(z.number())).default({}),
});
export type AdminTemplatePreview = z.infer<typeof adminTemplatePreviewSchema>;

export const adminTemplatePreviewResultSchema = z.object({
  subject: z.string().nullable(),
  body: z.string(),
  renderedAt: z.string().datetime(),
});
export type AdminTemplatePreviewResult = z.infer<typeof adminTemplatePreviewResultSchema>;

// ─── Message log schemas ───────────────────────────────────────────────────────

export const messageLogSchema = z.object({
  id: z.string().uuid(),
  templateKey: z.string(),
  channel: messageChannelSchema,
  recipient: z.string(),
  providerMessageId: z.string().nullable(),
  status: messageLogStatusSchema,
  errorMessage: z.string().nullable(),
  metadata: z.record(z.string(), z.unknown()),
  sentAt: z.string().datetime().nullable(),
  deliveredAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type MessageLog = z.infer<typeof messageLogSchema>;

export const adminMessageLogListQuerySchema = paginationSchema.extend({
  templateKey: z.string().optional(),
  channel: messageChannelSchema.optional(),
  status: messageLogStatusSchema.optional(),
  source: z.string().min(1).max(120).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});
export type AdminMessageLogListQuery = z.infer<typeof adminMessageLogListQuerySchema>;

export const adminMessageLogStatsQuerySchema = adminMessageLogListQuerySchema.omit({
  page: true,
  pageSize: true,
});
export type AdminMessageLogStatsQuery = z.infer<typeof adminMessageLogStatsQuerySchema>;

export const adminMessageLogListResponseSchema = paginatedSchema(messageLogSchema);
export type AdminMessageLogListResponse = z.infer<typeof adminMessageLogListResponseSchema>;

export const adminMessageLogStatsResponseSchema = z.object({
  total: z.number().int().nonnegative(),
  queued: z.number().int().nonnegative(),
  sent: z.number().int().nonnegative(),
  delivered: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  bounced: z.number().int().nonnegative(),
  emailTemplates: z.number().int().nonnegative(),
});
export type AdminMessageLogStatsResponse = z.infer<typeof adminMessageLogStatsResponseSchema>;

// ─── Broadcast send ───────────────────────────────────────────────────────────

// Each recipient can carry per-message variable overrides (e.g. personalised name).
// Global `variables` are merged first; per-recipient `vars` take precedence.
export const broadcastRecipientSchema = z.object({
  to: z.string().min(1).max(320),
  vars: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  metadata: z
    .object({
      rowNumber: z.number().int().positive().optional(),
      source: z.string().min(1).max(120).optional(),
      note: z.string().max(255).optional(),
    })
    .partial()
    .optional(),
});
export type BroadcastRecipient = z.infer<typeof broadcastRecipientSchema>;

export const adminMessageSendSchema = z.object({
  templateId: z.string().uuid(),
  recipients: z
    .array(broadcastRecipientSchema)
    .min(1, 'At least one recipient is required')
    .max(500, 'Maximum 500 recipients per send'),
  variables: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  mode: z.enum(['manual_compose']).default('manual_compose'),
  source: z.string().min(1).max(120).default('admin_compose'),
});
export type AdminMessageSend = z.infer<typeof adminMessageSendSchema>;

export const adminMessageSendResultSchema = z.object({
  dispatched: z.number(),
  accepted: z.number().int().nonnegative().default(0),
  rejected: z.number().int().nonnegative().default(0),
  templateKey: z.string(),
  channel: messageChannelSchema,
});
export type AdminMessageSendResult = z.infer<typeof adminMessageSendResultSchema>;

// Contact record returned by GET /admin/enquiries/contacts
export const enquiryContactSchema = z.object({
  mobile: z.string(),
  name: z.string().optional(),
  email: z.string().email().optional(),
});
export type EnquiryContact = z.infer<typeof enquiryContactSchema>;

// ─── Phase 4: recipient preparation (no send) ──────────────────────────────────

/**
 * Placeholder names that are filled by the system at send time and must never
 * be required from CSV/grid input. Kept here so client + server agree.
 * `unsubscribeUrl` remains supported as a legacy alias for older templates,
 * but `unsubscribe_url` stays the canonical header/value name.
 */
export const SYSTEM_PLACEHOLDERS = ['unsubscribe_url', 'unsubscribeUrl'] as const;
export type SystemPlaceholder = (typeof SYSTEM_PLACEHOLDERS)[number];

export function isSystemPlaceholderName(name: string): name is SystemPlaceholder {
  return (SYSTEM_PLACEHOLDERS as readonly string[]).includes(name);
}

export function normalizeSystemPlaceholderName(name: string): string {
  return name === 'unsubscribeUrl' ? 'unsubscribe_url' : name;
}

/** Placeholder name rule: letter first, then letters/digits/_. */
export const PLACEHOLDER_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]*$/;

/** Largest value length accepted for a single recipient placeholder cell. */
export const RECIPIENT_VALUE_MAX_LENGTH = 2000;

/** Maximum recipients accepted per validate request. */
export const RECIPIENT_BATCH_MAX = 2000;

/**
 * A single recipient row. `email` is accepted as a loose string here so that
 * invalid addresses surface as row-level errors instead of failing the whole
 * request. `values` holds per-recipient placeholder values (strings only).
 */
export const recipientInputSchema = z.object({
  email: z.string().max(320).default(''),
  values: z.record(z.string(), z.string().max(RECIPIENT_VALUE_MAX_LENGTH)).default({}),
});
export type RecipientInput = z.infer<typeof recipientInputSchema>;

/** Detected placeholder sets for a template subject/body. */
export const recipientPlaceholderSetSchema = z.object({
  /** Every placeholder detected (required + system). */
  all: z.array(z.string()),
  /** Placeholders the admin must provide per recipient (non-system). */
  required: z.array(z.string()),
  /** System placeholders excluded from recipient input. */
  system: z.array(z.string()),
});
export type RecipientPlaceholderSet = z.infer<typeof recipientPlaceholderSetSchema>;

export const recipientValidateRequestSchema = z
  .object({
    templateId: z.string().uuid().optional(),
    subject: z.string().max(2000).optional(),
    body: z.string().max(200_000).optional(),
    recipients: z.array(recipientInputSchema).min(1).max(RECIPIENT_BATCH_MAX),
  })
  .refine((value) => Boolean(value.templateId) || Boolean(value.body), {
    message: 'Provide a templateId or an inline body to detect placeholders from.',
    path: ['templateId'],
  });
export type RecipientValidateRequest = z.infer<typeof recipientValidateRequestSchema>;

export const recipientRowResultSchema = z.object({
  index: z.number().int().nonnegative(),
  email: z.string(),
  valid: z.boolean(),
  duplicate: z.boolean(),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
});
export type RecipientRowResult = z.infer<typeof recipientRowResultSchema>;

export const recipientValidateSummarySchema = z.object({
  totalRows: z.number().int().nonnegative(),
  validRows: z.number().int().nonnegative(),
  invalidRows: z.number().int().nonnegative(),
  duplicateEmails: z.number().int().nonnegative(),
  missingColumns: z.array(z.string()),
  extraColumns: z.array(z.string()),
});
export type RecipientValidateSummary = z.infer<typeof recipientValidateSummarySchema>;

export const recipientValidateResultSchema = z.object({
  placeholders: recipientPlaceholderSetSchema,
  summary: recipientValidateSummarySchema,
  rows: z.array(recipientRowResultSchema),
});
export type RecipientValidateResult = z.infer<typeof recipientValidateResultSchema>;

export const recipientPreviewRequestSchema = z.object({
  templateId: z.string().uuid(),
  recipient: recipientInputSchema,
});
export type RecipientPreviewRequest = z.infer<typeof recipientPreviewRequestSchema>;

export const recipientPreviewResultSchema = z.object({
  renderedSubject: z.string().nullable(),
  renderedBodyHtml: z.string(),
  missingPlaceholders: z.array(z.string()),
  warnings: z.array(z.string()),
});
export type RecipientPreviewResult = z.infer<typeof recipientPreviewResultSchema>;

// ─── Phase 5: validated campaign send ──────────────────────────────────────────

/**
 * Maximum recipients accepted by a single validated campaign send. Kept lower
 * than the validation batch cap to bound real delivery work per request.
 */
export const CAMPAIGN_SEND_BATCH_MAX = 500;

/** Why a recipient was skipped instead of sent. */
export const campaignSkipReasonSchema = z.enum([
  'invalid',
  'duplicate',
  'unsubscribed',
  'suppressed',
  'bounced',
]);
export type CampaignSkipReason = z.infer<typeof campaignSkipReasonSchema>;

/** Outcome of a single recipient in a validated campaign send. */
export const campaignSendOutcomeSchema = z.enum(['sent', 'failed', 'skipped']);
export type CampaignSendOutcome = z.infer<typeof campaignSendOutcomeSchema>;

/**
 * Validated campaign send request. Recipients reuse the recipient-prep row
 * shape. `dryRun` returns the planned skip/send breakdown without sending,
 * issuing unsubscribe tokens, or writing message logs.
 */
export const campaignSendRequestSchema = z.object({
  templateId: z.string().uuid(),
  recipients: z.array(recipientInputSchema).min(1).max(CAMPAIGN_SEND_BATCH_MAX),
  dryRun: z.boolean().default(false),
});
export type CampaignSendRequest = z.infer<typeof campaignSendRequestSchema>;

/** Per-recipient result. `email` is masked; tokens are never returned. */
export const campaignSendRecipientResultSchema = z.object({
  index: z.number().int().nonnegative(),
  email: z.string(),
  outcome: campaignSendOutcomeSchema,
  reason: z.string().nullable(),
  messageLogId: z.string().nullable(),
});
export type CampaignSendRecipientResult = z.infer<typeof campaignSendRecipientResultSchema>;

export const campaignSendSummarySchema = z.object({
  total: z.number().int().nonnegative(),
  sent: z.number().int().nonnegative(),
  failed: z.number().int().nonnegative(),
  skipped: z.number().int().nonnegative(),
  skippedInvalid: z.number().int().nonnegative(),
  skippedDuplicate: z.number().int().nonnegative(),
  skippedUnsubscribed: z.number().int().nonnegative(),
  skippedSuppressed: z.number().int().nonnegative(),
  skippedBounced: z.number().int().nonnegative(),
});
export type CampaignSendSummary = z.infer<typeof campaignSendSummarySchema>;

export const campaignSendResultSchema = z.object({
  templateKey: z.string(),
  channel: messageChannelSchema,
  category: z.string(),
  dryRun: z.boolean(),
  unsubscribeEnforced: z.boolean(),
  autoFooterAppended: z.boolean(),
  warnings: z.array(z.string()),
  summary: campaignSendSummarySchema,
  results: z.array(campaignSendRecipientResultSchema),
});
export type CampaignSendResult = z.infer<typeof campaignSendResultSchema>;
