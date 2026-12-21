import { z } from 'zod'

export const createApplicationSchema = z.object({
  jobId: z.union([z.string().min(1), z.number()]).optional(),
  job: z.union([z.string().min(1), z.number()]).optional(),
  resume: z.string().optional(),
  coverNote: z.string().max(4000).optional(),
  coverLetter: z.string().max(4000).optional(),
  answer: z.string().max(4000).optional(),
  aadhaarNumber: z.string().trim().regex(/^\d{12}$/, 'Aadhaar number must contain exactly 12 digits.').optional().or(z.literal('')),
  cgpa: z.coerce.number().min(0, 'CGPA must be between 0 and 10.').max(10, 'CGPA must be between 0 and 10.').optional(),
  graduationYear: z.coerce.number().min(2000).max(2100).optional()
}).passthrough().refine((data) => Boolean(data.jobId || data.job), {
  message: 'Valid jobId is required.'
})

export const VALID_APPLICATION_STATUSES = [
  'Applied',
  'Under Review',
  'Screening',
  'Shortlisted',
  'Assessment',
  'Interview',
  'Interview Scheduled',
  'Selected',
  'Hired',
  'Rejected',
  'Withdrawn'
]

export const updateApplicationStatusSchema = z.object({
  status: z.enum(VALID_APPLICATION_STATUSES),
  next: z.string().max(500).optional(),
  adminNotes: z.string().max(2000).optional(),
  rejectionReason: z.string().max(1000).optional(),
  interviewDate: z.union([z.string(), z.date()]).optional().nullable(),
  override: z.boolean().optional()
}).passthrough()
