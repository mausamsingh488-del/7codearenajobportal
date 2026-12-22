import { z } from 'zod'

export const registerProfileSchema = z.object({
  email: z.string().email('Invalid email address'),
  name: z.string().min(1, 'Name is required').max(120),
  username: z.string().min(3).max(40).optional(),
  state: z.string().max(100).optional(),
  // Never allow superadmin escalation from public signup
  role: z.enum(['user', 'recruiter', 'admin']).default('user'),
  companyName: z.string().max(160).optional().nullable(),
  photoURL: z.string().optional().nullable()
})

export const updateAuthProfileSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  companyName: z.string().max(160).optional().nullable(),
  photoURL: z.string().optional().nullable(),
  headline: z.string().max(180).optional(),
  location: z.string().max(120).optional(),
  summary: z.string().max(2000).optional(),
  skills: z.array(z.string()).optional()
})

export const passwordResetRequestSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address')
})
