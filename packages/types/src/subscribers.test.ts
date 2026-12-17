// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import { adminSubscriberExportRecipientsSchema } from './subscribers';

describe('adminSubscriberExportRecipientsSchema', () => {
  it('accepts an empty request (no filters, no placeholders)', () => {
    const parsed = adminSubscriberExportRecipientsSchema.parse({});
    expect(parsed).toEqual({ filters: {}, placeholders: [] });
  });

  it('accepts camelCase template placeholders', () => {
    const result = adminSubscriberExportRecipientsSchema.safeParse({
      placeholders: ['venueName', 'userName', 'eventDate', 'guestCount'],
    });
    expect(result.success).toBe(true);
  });

  it('accepts the unsubscribe_url system placeholder', () => {
    const result = adminSubscriberExportRecipientsSchema.safeParse({
      placeholders: ['unsubscribe_url'],
    });
    expect(result.success).toBe(true);
  });

  it('accepts an export with no city / source / date filters', () => {
    const result = adminSubscriberExportRecipientsSchema.safeParse({
      filters: {},
      placeholders: ['venueName'],
    });
    expect(result.success).toBe(true);
  });

  it('rejects placeholders containing commas or spaces', () => {
    expect(
      adminSubscriberExportRecipientsSchema.safeParse({ placeholders: ['venue name'] }).success,
    ).toBe(false);
    expect(
      adminSubscriberExportRecipientsSchema.safeParse({ placeholders: ['a,b'] }).success,
    ).toBe(false);
    expect(
      adminSubscriberExportRecipientsSchema.safeParse({ placeholders: ['1leading'] }).success,
    ).toBe(false);
  });
});
