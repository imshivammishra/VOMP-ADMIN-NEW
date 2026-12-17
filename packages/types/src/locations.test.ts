// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import { visitorLocationPreferenceUpsertSchema } from './locations';

const base = {
  sessionId: 'abcdef1234567890',
  countryCode: 'in',
};

describe('visitorLocationPreferenceUpsertSchema', () => {
  it('accepts a manual city selection without coordinates', () => {
    const result = visitorLocationPreferenceUpsertSchema.safeParse({
      ...base,
      city: 'Bengaluru',
      source: 'MANUAL',
    });

    expect(result.success).toBe(true);
  });

  it('accepts browser geolocation without a city because the API resolves it', () => {
    const result = visitorLocationPreferenceUpsertSchema.safeParse({
      ...base,
      latitude: 12.9716,
      longitude: 77.5946,
      source: 'BROWSER_GEOLOCATION',
    });

    expect(result.success).toBe(true);
    if (!result.success) {
      throw new Error('Expected browser geolocation to parse successfully.');
    }
    expect(result.data.city).toBeUndefined();
  });

  it('rejects browser geolocation without coordinates', () => {
    const result = visitorLocationPreferenceUpsertSchema.safeParse({
      ...base,
      source: 'BROWSER_GEOLOCATION',
    });

    expect(result.success).toBe(false);
  });

  it('rejects manual selections without a city', () => {
    const result = visitorLocationPreferenceUpsertSchema.safeParse({
      ...base,
      source: 'MANUAL',
    });

    expect(result.success).toBe(false);
  });
});
