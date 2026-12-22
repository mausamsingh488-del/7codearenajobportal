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
  companyLogo: z.string().max(400).optional(),
  companyWebsite: z.string().max(300).optional(),
  companyDescription: z.string().max(3000).optional(),
  companyType: z.string().max(80).optional(),
  industry: z.string().max(120).optional(),
  dept: z.string().max(100).optional(),
  category: z.string().max(100).optional(),
  description: z.string().trim().optional(),
  desc: z.string().trim().optional(),
  location: z.string().trim().optional(),
  loc: z.string().trim().optional(),
  state: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  workMode: z.enum(['Remote', 'Hybrid', 'Onsite', 'On-site']).optional(),
  mode: z.string().optional(),
  employmentType: z.string().optional(),
  type: z.string().optional(),
  exp: z.string().max(80).optional(),
  expLevel: z.string().max(80).optional(),
  experienceLevel: z.string().max(80).optional(),
  pay: z.string().max(100).optional(),
  salary: z.string().max(100).optional(),
  salaryMin: z.coerce.number().min(0).optional(),
  salaryMax: z.coerce.number().min(0).optional(),
  salaryPeriod: z.string().max(40).optional(),
  salaryCurrency: z.string().max(16).optional(),
  skills: z.union([z.array(z.string()), z.string()]).optional(),
  tags: z.array(z.string()).optional(),
  responsibilities: z.array(z.string()).optional(),
  requirements: z.array(z.string()).optional(),
  perks: z.array(z.string()).optional(),
  internshipDuration: z.coerce.number().min(0).max(60).optional(),
  internshipDurationUnit: z.string().max(30).optional(),
  workingHoursPerDay: z.coerce.number().min(1).max(24).optional(),
  workingDaysPerWeek: z.coerce.number().min(1).max(7).optional(),
  applicationDeadline: z.string().max(80).optional(),
  deadline: z.string().max(80).optional(),
  expiryDate: z.string().max(80).optional(),
  expiryDurationDays: EXPIRY_DURATION_FIELD.optional(),
  expiryDays: EXPIRY_DURATION_FIELD.optional(),
  applyLink: z.string().max(400).optional(),
  externalApplication: z.boolean().optional(),
  education: z.string().max(200).optional(),
  eligibleCourses: z.array(z.string()).optional(),
  eligibleBranches: z.array(z.string()).optional(),
  eligibleBatches: z.array(z.union([z.string(), z.number()])).optional(),
  minimumCGPA: z.coerce.number().min(0).max(10).optional(),
  cgpa: z.union([z.string(), z.number()]).optional(),
  backlogs: z.union([z.string(), z.number()]).optional(),
  minimumAge: z.coerce.number().min(15).max(100).optional(),
  maximumAge: z.coerce.number().min(15).max(100).optional(),
  minimumBattleArenaLevel: z.coerce.number().min(0).max(100).optional(),
  openings: z.coerce.number().min(1).optional(),
  ppo: z.boolean().optional(),
  duration: z.coerce.number().optional(),
  status: JOB_STATUS_FIELD.optional()
})

// Recruiter job edits must not alter status/verified/featured/ownership outside dedicated endpoints
export const updateJobSchema = createJobSchema.omit({ status: true }).partial()

export const renewJobSchema = z.object({
  expiryDurationDays: EXPIRY_DURATION_FIELD.optional().default(30),
  notes: z.string().trim().max(500).optional(),
  requireApproval: z.boolean().optional()
})

export const updateJobStatusSchema = z.object({
  status: JOB_STATUS_FIELD,
  reason: z.string().trim().max(500).optional(),
  expiryDurationDays: EXPIRY_DURATION_FIELD.optional(),
  override: z.boolean().optional()
})
