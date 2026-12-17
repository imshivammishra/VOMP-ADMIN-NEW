// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import { formatINR, maskMobile, pluralize } from './format';

describe('formatINR', () => {
  it('formats lakhs', () => {
    expect(formatINR(2_50_000)).toBe('₹2.5L');
  });
  it('formats thousands', () => {
    expect(formatINR(45_000)).toBe('₹45K');
  });
  it('formats small numbers', () => {
    expect(formatINR(500)).toBe('₹500');
  });
});

describe('maskMobile', () => {
  it('masks middle digits', () => {
    expect(maskMobile('+919876543210')).toBe('+91987XXXXX10');
  });
  it('returns placeholder for invalid input', () => {
    expect(maskMobile('garbage')).toBe('+91XXXXXXXXXX');
  });
});

describe('pluralize', () => {
  it('uses singular for 1', () => {
    expect(pluralize(1, 'guest')).toBe('guest');
  });
  it('uses plural for !=1', () => {
    expect(pluralize(2, 'guest')).toBe('guests');
  });
});
