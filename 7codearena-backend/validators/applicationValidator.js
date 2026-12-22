import { z } from 'zod'

export const createApplicationSchema = z.object({
  jobId: z.union([z.string().min(1), z.number()]).optional(),
  job: z.union([z.string().min(1), z.number()]).optional(),
  resume: z.string().optional(),
  resumeName: z.string().max(260).optional(),
  resumeUrl: z.string().max(500).optional(),
  currentPhoto: z.string().max(260).optional(),
  currentPhotoUrl: z.string().max(500).optional(),
  fullName: z.string().trim().max(120).optional(),
  candidateName: z.string().trim().max(120).optional(),
  email: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
  candidateEmail: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
  phone: z.string().trim().max(30).optional(),
  dateOfBirth: z.string().max(40).optional().nullable(),
  currentLocation: z.string().trim().max(120).optional(),
  coverNote: z.string().max(4000).optional(),
  coverLetter: z.string().max(4000).optional(),
  answer: z.string().max(4000).optional(),
  aadhaarNumber: z.string().trim().regex(/^\d{12}$/, 'Aadhaar number must contain exactly 12 digits.').optional().or(z.literal('')),
  isAppearingStudent: z.enum(['yes', 'no']).optional(),
  college: z.string().trim().max(200).optional(),
  course: z.string().trim().max(120).optional(),
  branch: z.string().trim().max(120).optional(),
  cgpa: z.coerce.number().min(0, 'CGPA must be between 0 and 10.').max(10, 'CGPA must be between 0 and 10.').optional(),
  graduationYear: z.coerce.number().min(2000).max(2100).optional(),
  github: z.string().trim().max(300).optional(),
  linkedin: z.string().trim().max(300).optional(),
  portfolio: z.string().trim().max(300).optional(),
  eligibilityCode: z.string().trim().max(64).optional(),
  instagramUsername: z.string().trim().max(100).optional(),
  socialLinkedin: z.string().trim().max(300).optional(),
  joinedWhatsappChannel: z.union([z.boolean(), z.enum(['true', 'false'])]).optional()
}).refine((data) => Boolean(data.jobId || data.job), {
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
})
