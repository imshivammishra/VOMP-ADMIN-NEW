// Developed by Builtify.

import { z } from 'zod';

import { mobileSchema, otpSchema } from './common';

export const otpRequestSchema = z.object({
  mobile: mobileSchema,
});
export type OtpRequest = z.infer<typeof otpRequestSchema>;

export const otpVerifySchema = z.object({
  mobile: mobileSchema,
  otp: otpSchema,
  locationSessionId: z.string().min(8).max(64).optional(),
});
export type OtpVerify = z.infer<typeof otpVerifySchema>;

export const adminLoginSchema = z.object({
  username: z.string().trim().min(3).max(120),
  password: z.string().min(8).max(200),
});
export type AdminLogin = z.infer<typeof adminLoginSchema>;

export const sessionSchema = z.object({
  accessToken: z.string(),
  user: z.object({
    id: z.string().uuid(),
    mobile: mobileSchema,
    name: z.string().nullable(),
    role: z.enum(['USER', 'ADMIN', 'SUPER_ADMIN']),
  }),
});
export type Session = z.infer<typeof sessionSchema>;
