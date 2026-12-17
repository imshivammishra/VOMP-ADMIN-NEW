// Developed by Builtify.

import type { AdminVenueSummary } from '@vomp/types';
import { describe, expect, it } from 'vitest';

import { buildAdminDestinationSummaries, filterAdminDestinations } from './destination-summary';

function venue(overrides: Partial<AdminVenueSummary> = {}): AdminVenueSummary {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    countryCode: 'in',
    slug: 'venue',
    name: 'Venue',
    city: 'Bengaluru',
    locality: null,
    venueType: 'Banquet Hall',
    rating: 4.5,
    reviewLabel: null,
    rooms: null,
    parking: null,
    foodPreference: null,
    venueAreas: [],
    facilities: [],
    tags: [],
    badges: [],
    isPartner: false,
    summary: null,
    capacityMin: 100,
    capacityMax: 400,
    eventTypes: [],
    coverImageUrl: null,
    galleryImageUrls: [],
    pricingCtaLabel: 'Request private quote',
    quoteRequired: true,
    countryName: 'India',
    stateName: 'Karnataka',
    priceDisplay: 'On request',
    status: 'PUBLISHED',
    showOnHome: false,
    homeSortOrder: null,
    updatedAt: '2026-06-20T10:00:00.000Z',
    ...overrides,
  };
}

describe('admin destination summaries', () => {
  it('groups venues by country, state and city with counts, types, capacity and rating', () => {
    const summaries = buildAdminDestinationSummaries([
      venue({
        id: 'a',
        name: 'Alpha',
        locality: 'JP Nagar',
        capacityMin: 100,
        capacityMax: 400,
        rating: 4.2,
        coverImageUrl: 'https://example.com/a.jpg',
      }),
      venue({
        id: 'b',
        name: 'Beta',
        locality: 'JP Nagar',
        venueType: 'Resort',
        status: 'DRAFT',
        capacityMin: 200,
        capacityMax: 600,
        rating: 4.8,
      }),
      venue({
        id: 'c',
        name: 'Gamma',
        city: 'Udaipur',
        stateName: 'Rajasthan',
        locality: 'Sukher',
        venueType: 'Resort',
        capacityMin: 50,
        capacityMax: 250,
        rating: null,
      }),
      venue({ id: 'd', name: 'No City', city: '  ' }),
    ]);

    expect(summaries).toHaveLength(2);
    const bengaluru = summaries.find((item) => item.city === 'Bengaluru')!;
    expect(bengaluru).toMatchObject({
      stateName: 'Karnataka',
      countryName: 'India',
      countryCode: 'in',
      totalVenues: 2,
      publishedVenues: 1,
      localityCount: 1,
      venueTypes: ['Banquet Hall', 'Resort'],
      capacityMin: 100,
      capacityMax: 600,
      averageRating: 4.5,
      imageUrl: 'https://example.com/a.jpg',
    });
    // Published venues are sorted before drafts.
    expect(bengaluru.venues.map((item) => item.name)).toEqual(['Alpha', 'Beta']);

    const udaipur = summaries.find((item) => item.city === 'Udaipur')!;
    expect(udaipur).toMatchObject({
      stateName: 'Rajasthan',
      totalVenues: 1,
      publishedVenues: 1,
      localityCount: 1,
      capacityMin: 50,
      capacityMax: 250,
      averageRating: null,
    });
  });

  it('filters destinations by city, state, country or venue type', () => {
    const summaries = buildAdminDestinationSummaries([
      venue({ city: 'Bengaluru', stateName: 'Karnataka', venueType: 'Banquet Hall' }),
      venue({ city: 'Udaipur', stateName: 'Rajasthan', venueType: 'Resort' }),
    ]);

    expect(filterAdminDestinations(summaries, 'udaipur').map((item) => item.city)).toEqual([
      'Udaipur',
    ]);
    expect(filterAdminDestinations(summaries, 'karnataka').map((item) => item.city)).toEqual([
      'Bengaluru',
    ]);
    expect(filterAdminDestinations(summaries, 'resort').map((item) => item.city)).toEqual([
      'Udaipur',
    ]);
    expect(filterAdminDestinations(summaries, '  ')).toHaveLength(2);
  });
});
