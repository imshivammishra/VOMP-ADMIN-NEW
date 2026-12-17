// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import { createEnquirySchema, createPriceBeatChallengeSchema } from './enquiries';

const enquiryBase = {
  source: 'QUICK_QUOTE' as const,
  name: 'Aanya Sharma',
  mobile: '+919876543210',
  context: {},
};

const priceBeatBase = {
  name: 'Aanya Sharma',
  mobile: '+919876543210',
  quotation: {
    uploadId: '11111111-1111-4111-8111-111111111111',
    key: 'private/enquiries/price-beat/test.pdf',
    contentType: 'application/pdf' as const,
    sizeBytes: 1024,
  },
  context: {},
};

describe('enquiry email normalization', () => {
  it('accepts omitted, blank, whitespace, and trimmed valid email on create enquiry', () => {
    expect(createEnquirySchema.safeParse(enquiryBase).success).toBe(true);

    const blankResult = createEnquirySchema.safeParse({
      ...enquiryBase,
      email: '',
      marketingConsent: true,
    });
    expect(blankResult.success).toBe(true);
    if (!blankResult.success) {
      throw new Error('Expected blank email enquiry to parse successfully.');
    }
    expect(blankResult.data.email).toBeUndefined();

    const whitespaceResult = createEnquirySchema.safeParse({
      ...enquiryBase,
      email: '   ',
      marketingConsent: true,
    });
    expect(whitespaceResult.success).toBe(true);
    if (!whitespaceResult.success) {
      throw new Error('Expected whitespace email enquiry to parse successfully.');
    }
    expect(whitespaceResult.data.email).toBeUndefined();

    const validResult = createEnquirySchema.safeParse({
      ...enquiryBase,
      email: '  tech.adarsharma@gmail.com  ',
    });
    expect(validResult.success).toBe(true);
    if (!validResult.success) {
      throw new Error('Expected valid email enquiry to parse successfully.');
    }
    expect(validResult.data.email).toBe('tech.adarsharma@gmail.com');
  });

  it('rejects invalid non-empty email on create enquiry', () => {
    const result = createEnquirySchema.safeParse({
      ...enquiryBase,
      email: 'invalid-email',
    });

    expect(result.success).toBe(false);
    if (result.success) {
      throw new Error('Expected invalid email enquiry to fail validation.');
    }
    expect(result.error.flatten().fieldErrors.email).toEqual(['Invalid email']);
  });

  it('normalizes optional email the same way for price beat challenges', () => {
    const blankResult = createPriceBeatChallengeSchema.safeParse({
      ...priceBeatBase,
      email: ' ',
      marketingConsent: true,
    });
    expect(blankResult.success).toBe(true);
    if (!blankResult.success) {
      throw new Error('Expected blank email price beat challenge to parse successfully.');
    }
    expect(blankResult.data.email).toBeUndefined();

    const validResult = createPriceBeatChallengeSchema.safeParse({
      ...priceBeatBase,
      email: 'lead@example.com',
    });
    expect(validResult.success).toBe(true);
    if (!validResult.success) {
      throw new Error('Expected valid email price beat challenge to parse successfully.');
    }
    expect(validResult.data.email).toBe('lead@example.com');
  });
});