import { z } from 'zod'

const EXPIRY_DURATION_FIELD = z.coerce
  .number()
  .refine((val) => [15, 30, 45, 60].includes(val), {
    message: 'expiryDurationDays must be 15, 30, 45, or 60'
  })

const JOB_STATUS_FIELD = z.enum([
  'Draft',
  'Pending',
  'Active',
  'Paused',
  'Expired',
  'Closed',
  'Rejected',
  'DRAFT',
  'PENDING',
  'ACTIVE',
  'PAUSED',
  'EXPIRED',
  'CLOSED',
  'REJECTED',
  'Open'
])

export const createJobSchema = z.object({
  title: z.string().trim().min(2, 'Job title must be at least 2 characters').max(160),
  company: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().optional(),
  desc: z.string().trim().optional(),
  location: z.string().trim().optional(),
  loc: z.string().trim().optional(),
  workMode: z.enum(['Remote', 'Hybrid', 'Onsite', 'On-site']).optional(),
  mode: z.string().optional(),
  employmentType: z.string().optional(),
  type: z.string().optional(),
  skills: z.union([z.array(z.string()), z.string()]).optional(),
  salaryMin: z.coerce.number().min(0).optional(),
  salaryMax: z.coerce.number().min(0).optional(),
  minimumCGPA: z.coerce.number().min(0).max(10).optional(),
  minimumAge: z.coerce.number().min(15).max(100).optional(),
  maximumAge: z.coerce.number().min(15).max(100).optional(),
  openings: z.coerce.number().min(1).optional(),
  expiryDurationDays: EXPIRY_DURATION_FIELD.optional(),
  status: JOB_STATUS_FIELD.optional()
}).passthrough()

export const updateJobSchema = createJobSchema.partial().passthrough()

export const renewJobSchema = z.object({
  expiryDurationDays: EXPIRY_DURATION_FIELD.optional().default(30),
  notes: z.string().trim().max(500).optional()
}).passthrough()

export const updateJobStatusSchema = z.object({
  status: JOB_STATUS_FIELD,
  reason: z.string().trim().max(500).optional()
}).passthrough()
