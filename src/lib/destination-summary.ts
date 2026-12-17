// Developed by Builtify.

import type { AdminVenueSummary } from '@vomp/types';

/**
 * Admin view of a destination: derived from the venue catalogue because the
 * public website also aggregates destinations from published venues grouped
 * by country/state/city (there is no separate destination table).
 */
export interface AdminDestinationSummary {
  key: string;
  city: string;
  stateName: string;
  countryName: string;
  countryCode: string;
  totalVenues: number;
  publishedVenues: number;
  localityCount: number;
  venueTypes: string[];
  capacityMin: number;
  capacityMax: number;
  averageRating: number | null;
  imageUrl: string | null;
  venues: AdminVenueSummary[];
}

function uniqueStrings(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function buildAdminDestinationSummaries(
  venues: readonly AdminVenueSummary[],
): AdminDestinationSummary[] {
  const buckets = new Map<string, AdminVenueSummary[]>();

  for (const venue of venues) {
    const city = venue.city?.trim();
    if (!city) continue;
    const countryCode = venue.countryCode.toLowerCase();
    const stateName = venue.stateName?.trim() || '';
    const key = `${countryCode}:${stateName.toLowerCase()}:${city.toLowerCase()}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(venue);
    else buckets.set(key, [venue]);
  }

  const summaries: AdminDestinationSummary[] = [];

  for (const [key, bucket] of buckets) {
    const first = bucket[0];
    if (!first) continue;

    let capacityMin = Number.POSITIVE_INFINITY;
    let capacityMax = 0;
    let ratingTotal = 0;
    let ratingCount = 0;

    for (const venue of bucket) {
      if (venue.capacityMin > 0) capacityMin = Math.min(capacityMin, venue.capacityMin);
      if (venue.capacityMax > 0) capacityMax = Math.max(capacityMax, venue.capacityMax);
      if (typeof venue.rating === 'number' && venue.rating > 0) {
        ratingTotal += venue.rating;
        ratingCount += 1;
      }
    }

    const localities = uniqueStrings(bucket.map((venue) => venue.locality ?? ''));
    const imageUrl =
      bucket.find((venue) => venue.coverImageUrl)?.coverImageUrl ??
      bucket.find((venue) => venue.galleryImageUrls.length > 0)?.galleryImageUrls[0] ??
      null;

    summaries.push({
      key,
      city: first.city.trim(),
      stateName: first.stateName.trim(),
      countryName: first.countryName.trim(),
      countryCode: first.countryCode.toLowerCase(),
      totalVenues: bucket.length,
      publishedVenues: bucket.filter((venue) => venue.status === 'PUBLISHED').length,
      localityCount: localities.length,
      venueTypes: uniqueStrings(bucket.map((venue) => venue.venueType ?? '')),
      capacityMin: Number.isFinite(capacityMin) ? capacityMin : 0,
      capacityMax,
      averageRating: ratingCount > 0 ? Math.round((ratingTotal / ratingCount) * 10) / 10 : null,
      imageUrl,
      venues: [...bucket].sort((left, right) => {
        if (left.status === right.status) return left.name.localeCompare(right.name);
        if (left.status === 'PUBLISHED') return -1;
        if (right.status === 'PUBLISHED') return 1;
        return left.name.localeCompare(right.name);
      }),
    });
  }

  return summaries.sort((left, right) => {
    if (right.publishedVenues !== left.publishedVenues) {
      return right.publishedVenues - left.publishedVenues;
    }
    if (right.totalVenues !== left.totalVenues) return right.totalVenues - left.totalVenues;
    if (left.city.localeCompare(right.city) !== 0) return left.city.localeCompare(right.city);
    return left.stateName.localeCompare(right.stateName);
  });
}

export function filterAdminDestinations(
  destinations: readonly AdminDestinationSummary[],
  query: string,
): AdminDestinationSummary[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return [...destinations];

  return destinations.filter((destination) => {
    if (destination.city.toLowerCase().includes(normalized)) return true;
    if (destination.stateName.toLowerCase().includes(normalized)) return true;
    if (destination.countryName.toLowerCase().includes(normalized)) return true;
    if (destination.countryCode.includes(normalized)) return true;
    return destination.venueTypes.some((type) => type.toLowerCase().includes(normalized));
  });
}
