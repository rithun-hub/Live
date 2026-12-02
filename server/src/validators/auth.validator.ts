import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address'),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username cannot exceed 30 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Username can only contain letters, numbers, underscores, and dashes'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  displayName: z.string().trim().min(2, 'Display name must be at least 2 characters').max(50),
});

export const loginSchema = z.object({
  emailOrUsername: z.string().trim().min(1, 'Email or username is required'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address'),
});

export const resetPasswordSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address'),
  otp: z.string().trim().regex(/^\d{6}$/, 'Recovery code must be 6 digits'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required'),
});

export const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(50).optional(),
  bio: z.string().max(300).optional(),
  country: z.string().max(100).optional(),
  website: z.string().url().or(z.literal('')).optional(),
});

export const updatePreferenceSchema = z.object({
  theme: z.enum(['AUTO', 'DARK', 'LIGHT']).optional(),
  preferredLanguage: z.string().min(2).max(10).optional(),
  emailNotifications: z.boolean().optional(),
  autoPlayNext: z.boolean().optional(),
  defaultQuality: z.string().optional(),
});

