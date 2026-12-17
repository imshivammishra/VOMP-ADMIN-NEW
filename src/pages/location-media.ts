// Developed by Builtify.

import type { AdminMediaPresign, AdminVenueMediaItem } from '@vomp/types';

export function buildCountryFlagUploadRequest(
  file: Pick<File, 'type' | 'size' | 'name'>,
): AdminMediaPresign {
  return {
    kind: 'IMAGE',
    contentType: file.type || 'image/png',
    sizeBytes: file.size,
    fileName: file.name,
    purpose: 'COUNTRY_FLAG',
  };
}

export function resolveUploadedImagePreviewUrl(
  media: Pick<AdminVenueMediaItem, 'variants' | 'thumbnailUrl' | 'url'>,
): string | null {
  return media.variants?.thumbnail ?? media.thumbnailUrl ?? media.url ?? null;
}
