// Developed by Builtify.

import { describe, expect, it } from 'vitest';

import { mobileSchema, otpSchema } from './common';

describe('common schemas', () => {
  it('accepts a valid +91 mobile', () => {
    expect(mobileSchema.safeParse('+919876543210').success).toBe(true);
  });

  it('rejects mobile starting with non-6-9', () => {
    expect(mobileSchema.safeParse('+915123456789').success).toBe(false);
  });

  it('rejects mobile without +91', () => {
    expect(mobileSchema.safeParse('9876543210').success).toBe(false);
  });

  it('accepts 6-digit OTP', () => {
    expect(otpSchema.safeParse('123456').success).toBe(true);
  });

  it('rejects 5-digit OTP', () => {
    expect(otpSchema.safeParse('12345').success).toBe(false);
  });
});
