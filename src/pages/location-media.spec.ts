// Developed by Builtify.

import type { AdminVenueMediaItem } from '@vomp/types';
import { describe, expect, it } from 'vitest';

import {
  buildCountryFlagUploadRequest,
  resolveUploadedImagePreviewUrl,
} from './location-media';

describe('location-media helpers', () => {
  it('builds country flag uploads with the country-flag purpose', () => {
    expect(
      buildCountryFlagUploadRequest({
        name: 'italy-flag.png',
        type: 'image/png',
        size: 2048,
      }),
    ).toEqual({
      kind: 'IMAGE',
      contentType: 'image/png',
      sizeBytes: 2048,
      fileName: 'italy-flag.png',
      purpose: 'COUNTRY_FLAG',
    });
  });

  it('falls back to png when the browser omits the mime type', () => {
    expect(
      buildCountryFlagUploadRequest({
        name: 'flag',
        type: '',
        size: 512,
      }),
    ).toEqual(
      expect.objectContaining({
        contentType: 'image/png',
        purpose: 'COUNTRY_FLAG',
      }),
    );
  });

  it('prefers generated thumbnails before original URLs for previews', () => {
    const media = {
      variants: {
        thumbnail: 'https://cdn.example.com/public/countries/flags/demo/thumbnail.webp',
        card: 'https://cdn.example.com/public/countries/flags/demo/card.webp',
        gallery: 'https://cdn.example.com/public/countries/flags/demo/gallery.webp',
        full: 'https://cdn.example.com/public/countries/flags/demo/full.webp',
      },
      thumbnailUrl: 'https://cdn.example.com/public/countries/flags/demo/original.png',
      url: 'https://cdn.example.com/public/countries/flags/demo/original.png',
    } satisfies Pick<AdminVenueMediaItem, 'variants' | 'thumbnailUrl' | 'url'>;

    expect(resolveUploadedImagePreviewUrl(media)).toBe(
      'https://cdn.example.com/public/countries/flags/demo/thumbnail.webp',
    );
  });

  it('uses the original asset when no thumbnail variants are available', () => {
    const media = {
      variants: null,
      thumbnailUrl: 'https://cdn.example.com/public/countries/flags/demo/original.svg',
      url: 'https://cdn.example.com/public/countries/flags/demo/original.svg',
    } satisfies Pick<AdminVenueMediaItem, 'variants' | 'thumbnailUrl' | 'url'>;

    expect(resolveUploadedImagePreviewUrl(media)).toBe(
      'https://cdn.example.com/public/countries/flags/demo/original.svg',
    );
  });
});
