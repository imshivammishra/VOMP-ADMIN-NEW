// Developed by Builtify.

import type { AdminVenueMediaItem } from '@vomp/types';

export function moveMedia(
  items: AdminVenueMediaItem[],
  from: number,
  to: number,
): AdminVenueMediaItem[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  if (!item) return next;
  next.splice(to, 0, item);
  return next;
}

export function reorderMediaById(
  items: AdminVenueMediaItem[],
  draggedMediaId: string,
  targetMediaId: string,
): AdminVenueMediaItem[] {
  if (draggedMediaId === targetMediaId) return items;

  const from = items.findIndex((item) => item.id === draggedMediaId);
  const to = items.findIndex((item) => item.id === targetMediaId);
  if (from < 0 || to < 0) return items;

  return moveMedia(items, from, to);
}

export function removableVenueImageIds(items: AdminVenueMediaItem[]): string[] {
  return items.filter((item) => item.kind === 'IMAGE').map((item) => item.id);
}
