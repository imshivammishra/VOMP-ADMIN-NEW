// Developed by Builtify.

import { z } from 'zod';

import { uuidSchema } from './common';

export const mediaOwnerTypeSchema = z.enum(['VENUE', 'BLOG']);
export type MediaOwnerType = z.infer<typeof mediaOwnerTypeSchema>;

export const mediaKindSchema = z.enum(['IMAGE', 'VIDEO']);
export type MediaKind = z.infer<typeof mediaKindSchema>;

export const mediaStateSchema = z.enum(['PENDING', 'READY', 'FAILED']);
export type MediaState = z.infer<typeof mediaStateSchema>;

// Upload purpose lets the API route an upload to the correct processing path.
// VENUE (default) runs the watermark + WebP variant pipeline; EMAIL_TEMPLATE
// keeps the original email-client-compatible image with no watermarking;
// COUNTRY_FLAG keeps the original icon asset so SVG and compact raster flags
// can be rendered cleanly in the public selector.
export const mediaPurposeSchema = z.enum(['VENUE', 'EMAIL_TEMPLATE', 'COUNTRY_FLAG']);
export type MediaPurpose = z.infer<typeof mediaPurposeSchema>;

export const mediaVariantsSchema = z.object({
  thumbnail: z.string().url(),
  card: z.string().url(),
  gallery: z.string().url(),
  full: z.string().url(),
});
export type MediaVariants = z.infer<typeof mediaVariantsSchema>;

// Per-kind upload size caps. Keep these in sync with MediaService limits
// in apps/api/src/modules/media/media.service.ts (MAX_IMAGE_BYTES /
// MAX_VIDEO_BYTES) so client-side validation rejects oversize uploads
// before the API does.
export const ADMIN_MEDIA_IMAGE_MAX_BYTES = 15 * 1024 * 1024;
export const ADMIN_MEDIA_VIDEO_MAX_BYTES = 100 * 1024 * 1024;
/**
 * Largest possible size across kinds. Use only for transport-level limits
 * (e.g. raw body parser headroom) — per-request validation must enforce the
 * kind-specific cap above.
 */
export const ADMIN_MEDIA_MAX_BYTES = ADMIN_MEDIA_VIDEO_MAX_BYTES;

export const adminMediaPresignSchema = z
  .object({
    kind: mediaKindSchema.default('IMAGE'),
    contentType: z.string().min(1).max(80),
    sizeBytes: z.coerce.number().int().positive(),
    fileName: z.string().min(1).max(255).optional(),
    purpose: mediaPurposeSchema.optional(),
  })
  .superRefine((value, ctx) => {
    const max =
      value.kind === 'VIDEO' ? ADMIN_MEDIA_VIDEO_MAX_BYTES : ADMIN_MEDIA_IMAGE_MAX_BYTES;
    if (value.sizeBytes > max) {
      ctx.addIssue({
        code: z.ZodIssueCode.too_big,
        type: 'number',
        inclusive: true,
        maximum: max,
        path: ['sizeBytes'],
        message: `sizeBytes exceeds the ${value.kind === 'VIDEO' ? 'video' : 'image'} upload limit`,
      });
    }
  });
export type AdminMediaPresign = z.infer<typeof adminMediaPresignSchema>;

export const adminMediaPresignResponseSchema = z.object({
  mediaId: uuidSchema,
  key: z.string().min(1),
  url: z.string().url(),
  requiredHeaders: z.record(z.string(), z.string()),
});
export type AdminMediaPresignResponse = z.infer<typeof adminMediaPresignResponseSchema>;

export const adminMediaFinalizeSchema = z.object({
  mediaId: uuidSchema,
});
export type AdminMediaFinalize = z.infer<typeof adminMediaFinalizeSchema>;

// Result of finalizing an EMAIL_TEMPLATE image upload. The image keeps its
// original (email-client-compatible) format and is referenced by public URL
// inside the rich-text editor — never embedded as base64.
export const adminEmailImageFinalizeResponseSchema = z.object({
  mediaId: uuidSchema,
  url: z.string().url(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});
export type AdminEmailImageFinalizeResponse = z.infer<
  typeof adminEmailImageFinalizeResponseSchema
>;

export const adminVenueMediaItemSchema = z.object({
  id: uuidSchema,
  kind: mediaKindSchema,
  state: mediaStateSchema,
  fileName: z.string().nullable(),
  url: z.string().url().nullable(),
  thumbnailUrl: z.string().url().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  sortOrder: z.number().int().nullable(),
  createdAt: z.string().datetime(),
  variants: mediaVariantsSchema.nullable(),
});
export type AdminVenueMediaItem = z.infer<typeof adminVenueMediaItemSchema>;

export const adminVenueMediaListResponseSchema = z.object({
  items: z.array(adminVenueMediaItemSchema),
  coverMediaId: uuidSchema.nullable(),
  uploadsEnabled: z.boolean(),
});
export type AdminVenueMediaListResponse = z.infer<typeof adminVenueMediaListResponseSchema>;

export const adminVenueMediaAttachSchema = z.object({
  mediaId: uuidSchema,
});
export type AdminVenueMediaAttach = z.infer<typeof adminVenueMediaAttachSchema>;

export const adminVenueMediaReorderSchema = z.object({
  mediaIds: z.array(uuidSchema).min(1),
});
export type AdminVenueMediaReorder = z.infer<typeof adminVenueMediaReorderSchema>;

export const adminVenueMediaSetCoverSchema = z.object({
  mediaId: uuidSchema,
});
export type AdminVenueMediaSetCover = z.infer<typeof adminVenueMediaSetCoverSchema>;

export const adminVenueMediaSetVideoThumbnailSchema = z.object({
  thumbnailMediaId: z.union([uuidSchema, z.null()]),
});
export type AdminVenueMediaSetVideoThumbnail = z.infer<
  typeof adminVenueMediaSetVideoThumbnailSchema
>;
