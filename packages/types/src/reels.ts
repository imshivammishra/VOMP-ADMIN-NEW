// Developed by Builtify.

import { z } from 'zod';

import { uuidSchema } from './common';

export const YOUTUBE_VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

/**
 * Normalises every common YouTube URL shape (Shorts, watch, youtu.be,
 * embed, live, music) or a bare video ID to a bare 11-character video ID.
 */
export function parseYouTubeVideoId(input: string | null | undefined): string | null {
  if (!input) return null;

  const value = input.trim();
  if (!value) return null;
  if (YOUTUBE_VIDEO_ID_PATTERN.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value.includes('://') ? value : `https://${value}`);
  } catch {
    return null;
  }

  const host = url.hostname
    .toLowerCase()
    .replace(/^www\./, '')
    .replace(/^m\./, '');
  const segments = url.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    const candidate = segments[0];
    return candidate && YOUTUBE_VIDEO_ID_PATTERN.test(candidate) ? candidate : null;
  }

  if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    const pathPrefix = segments[0];
    if (
      pathPrefix === 'shorts' ||
      pathPrefix === 'embed' ||
      pathPrefix === 'live' ||
      pathPrefix === 'v'
    ) {
      const candidate = segments[1];
      if (candidate && YOUTUBE_VIDEO_ID_PATTERN.test(candidate)) return candidate;
    }

    const queryId = url.searchParams.get('v');
    if (queryId && YOUTUBE_VIDEO_ID_PATTERN.test(queryId)) return queryId;
  }

  return null;
}

export function buildYouTubeShortUrl(videoId: string): string {
  return `https://www.youtube.com/shorts/${videoId}`;
}

export function buildYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hq2.jpg`;
}

export const reelSchema = z.object({
  id: uuidSchema,
  videoId: z.string().regex(YOUTUBE_VIDEO_ID_PATTERN),
  title: z.string().trim().min(1).max(240),
  videoUrl: z.string().url(),
  thumbnailUrl: z.string().url(),
  venueName: z.string().nullable(),
  location: z.string().nullable(),
  sortOrder: z.number().int().min(0).max(9999),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type Reel = z.infer<typeof reelSchema>;

export const reelsListResponseSchema = z.object({
  items: z.array(reelSchema),
});
export type ReelsListResponse = z.infer<typeof reelsListResponseSchema>;

const optionalNullableText = (max: number) =>
  z.preprocess(
    (value) => {
      if (typeof value !== 'string') return value;
      const trimmed = value.trim();
      return trimmed === '' ? null : trimmed;
    },
    z.string().max(max).nullable().optional(),
  );

const optionalTitle = z.preprocess(
  (value) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed === '' ? undefined : trimmed;
  },
  z.string().min(1).max(240).optional(),
);

export const reelCreateSchema = z.object({
  url: z.string().trim().min(1, 'Enter a YouTube Shorts link or video ID.').max(500),
  title: optionalTitle,
  venueName: optionalNullableText(160),
  location: optionalNullableText(160),
  thumbnailUrl: z
    .preprocess(
      (value) => {
        if (typeof value !== 'string') return value;
        const trimmed = value.trim();
        return trimmed === '' ? null : trimmed;
      },
      z.string().url('Use a full image URL.').max(500).nullable().optional(),
    ),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});
export type ReelCreate = z.infer<typeof reelCreateSchema>;

export const reelUpdateSchema = z.object({
  url: z.string().trim().min(1).max(500).optional(),
  title: z.string().trim().min(1).max(240).optional(),
  venueName: optionalNullableText(160),
  location: optionalNullableText(160),
  thumbnailUrl: z
    .preprocess(
      (value) => {
        if (typeof value !== 'string') return value;
        const trimmed = value.trim();
        return trimmed === '' ? null : trimmed;
      },
      z.string().url('Use a full image URL.').max(500).nullable().optional(),
    ),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});
export type ReelUpdate = z.infer<typeof reelUpdateSchema>;

export const MAX_REEL_BULK_LINES = 100;

export const reelBulkCreateSchema = z.object({
  input: z
    .string()
    .trim()
    .min(1, 'Paste at least one YouTube Shorts link.')
    .max(50_000, 'Keep the bulk list under 50,000 characters.'),
});
export type ReelBulkCreate = z.infer<typeof reelBulkCreateSchema>;

export const reelBulkSkippedSchema = z.object({
  lineNumber: z.number().int().positive(),
  value: z.string(),
  reason: z.enum(['duplicate', 'invalid']),
  message: z.string(),
});
export type ReelBulkSkipped = z.infer<typeof reelBulkSkippedSchema>;

export const reelBulkCreateResultSchema = z.object({
  created: z.array(reelSchema),
  skipped: z.array(reelBulkSkippedSchema),
  totalLines: z.number().int().nonnegative(),
});
export type ReelBulkCreateResult = z.infer<typeof reelBulkCreateResultSchema>;

export const reelReorderSchema = z.object({
  ids: z.array(uuidSchema).min(1),
});
export type ReelReorder = z.infer<typeof reelReorderSchema>;
