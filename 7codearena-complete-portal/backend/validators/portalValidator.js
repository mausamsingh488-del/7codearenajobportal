import { z } from 'zod'

export const createCampusDriveSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  colleges: z.union([z.array(z.string()), z.string()]).optional(),
  targetRoles: z.union([z.array(z.string()), z.string()]).optional(),
  minCgpa: z.union([z.string(), z.number()]).optional(),
  maxBacklogs: z.union([z.string(), z.number()]).optional(),
  driveDate: z.string().optional(),
  mode: z.string().optional(),
  status: z.string().optional()
}).passthrough()

export const createInterviewSchema = z.object({
  candidateId: z.union([z.string(), z.number()]).optional(),
  name: z.string().trim().optional(),
  role: z.string().trim().optional(),
  jobTitle: z.string().trim().optional(),
  company: z.string().trim().optional(),
  date: z.string().optional(),
  time: z.string().optional(),
  round: z.string().optional(),
  mode: z.string().optional(),
  link: z.string().optional()
}).passthrough()

export const createAssessmentSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  type: z.string().optional(),
  job: z.string().optional(),
  mins: z.coerce.number().min(5).max(300).optional(),
  totalMarks: z.coerce.number().min(1).optional(),
  cutoff: z.coerce.number().min(0).optional()
}).passthrough()

export const createMessageSchema = z.object({
  text: z.string().trim().min(1, 'Message text is required').max(4000),
  candidateId: z.union([z.string(), z.number()]).optional(),
  sender: z.enum(['recruiter', 'seeker', 'candidate', 'user']).optional(),
  senderName: z.string().max(120).optional()
}).passthrough()

export const createJobAlertSchema = z.object({
  title: z.string().trim().min(1, 'Alert title is required').max(140),
  keyword: z.string().max(120).optional(),
  location: z.string().max(120).optional(),
  jobType: z.string().optional(),
  workMode: z.string().optional(),
  minSalary: z.coerce.number().min(0).optional(),
  frequency: z.enum(['instant', 'daily', 'weekly']).optional(),
  channels: z.array(z.string()).optional()
}).passthrough()

export const createReviewSchema = z.object({
  company: z.string().trim().min(1, 'Company name is required').max(160),
  role: z.string().trim().min(1, 'Role is required').max(160),
  rating: z.coerce.number().min(1).max(5),
  pros: z.string().trim().min(2, 'Pros are required').max(2000),
  cons: z.string().trim().min(2, 'Cons are required').max(2000),
  interviewDifficulty: z.enum(['Easy', 'Moderate', 'Hard']).optional(),
  interviewExperience: z.string().trim().min(2, 'Interview experience is required').max(3000)
}).passthrough()

export const createJobReportSchema = z.object({
  jobId: z.union([z.string().min(1), z.number()]),
  reason: z.string().trim().min(2, 'Report reason is required').max(200),
  details: z.string().max(2000).optional()
}).passthrough()

export const aiPromptSchema = z.object({
  prompt: z.string().trim().min(1, 'Prompt is required').max(2000)
})
