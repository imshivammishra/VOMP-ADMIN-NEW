// Developed by Builtify.

import type { AdminVenueMediaItem } from '@vomp/types';
import { describe, expect, it } from 'vitest';

import { moveMedia, removableVenueImageIds, reorderMediaById } from './venue-media-order';

function makeItem(id: string): AdminVenueMediaItem {
  return {
    id,
    kind: 'IMAGE',
    state: 'READY',
    fileName: `${id}.jpg`,
    url: `https://example.com/${id}.jpg`,
    thumbnailUrl: null,
    width: 1200,
    height: 800,
    sortOrder: 0,
    createdAt: '2026-06-19T00:00:00.000Z',
    variants: {
      thumbnail: `https://example.com/${id}-thumb.webp`,
      card: `https://example.com/${id}-card.webp`,
      gallery: `https://example.com/${id}-gallery.webp`,
      full: `https://example.com/${id}-full.webp`,
    },
  };
}

describe('venue-media-order', () => {
  it('moves an item from one index to another', () => {
    const items = [makeItem('one'), makeItem('two'), makeItem('three')];

    expect(moveMedia(items, 2, 0).map((item) => item.id)).toEqual(['three', 'one', 'two']);
  });

  it('reorders by media ids for drag and drop', () => {
    const items = [makeItem('one'), makeItem('two'), makeItem('three')];

    expect(reorderMediaById(items, 'one', 'three').map((item) => item.id)).toEqual([
      'two',
      'three',
      'one',
    ]);
  });

  it('returns the same list when the ids are invalid or unchanged', () => {
    const items = [makeItem('one'), makeItem('two')];

    expect(reorderMediaById(items, 'one', 'one')).toBe(items);
    expect(reorderMediaById(items, 'missing', 'two')).toBe(items);
    expect(reorderMediaById(items, 'one', 'missing')).toBe(items);
  });

  it('collects only image media ids for bulk removal actions', () => {
    const items = [
      makeItem('one'),
      {
        ...makeItem('video-one'),
        kind: 'VIDEO',
        variants: null,
      } satisfies AdminVenueMediaItem,
      {
        ...makeItem('failed-image'),
        state: 'FAILED',
      } satisfies AdminVenueMediaItem,
    ];

    expect(removableVenueImageIds(items)).toEqual(['one', 'failed-image']);
  });
});
