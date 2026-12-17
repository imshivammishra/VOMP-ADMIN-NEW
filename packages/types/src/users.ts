// Developed by Builtify.

import { z } from 'zod';

import { mobileSchema, uuidSchema } from './common';

export const roleSchema = z.enum(['USER', 'ADMIN', 'SUPER_ADMIN']);
export type Role = z.infer<typeof roleSchema>;

export const userProfileSchema = z.object({
  id: uuidSchema,
  mobile: mobileSchema,
  name: z.string().nullable(),
  email: z.string().email().nullable(),
  role: roleSchema,
  commPrefs: z.object({
    email: z.boolean(),
    sms: z.boolean(),
  }),
});
export type UserProfile = z.infer<typeof userProfileSchema>;

export const updateProfileSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  commPrefs: z
    .object({
      email: z.boolean(),
      sms: z.boolean(),
    })
    .optional(),
});
export type UpdateProfile = z.infer<typeof updateProfileSchema>;
