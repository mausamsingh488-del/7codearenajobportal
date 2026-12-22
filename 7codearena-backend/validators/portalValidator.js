import { z } from 'zod'

export const createCampusDriveSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  colleges: z.union([z.array(z.string()), z.string()]).optional(),
  targetRoles: z.union([z.array(z.string()), z.string()]).optional(),
  minCgpa: z.union([z.string(), z.number()]).optional(),
  maxBacklogs: z.union([z.string(), z.number()]).optional(),
  driveDate: z.string().optional(),
  mode: z.string().optional(),
  status: z.string().optional(),
  currentRound: z.string().max(120).optional(),
  registeredStudents: z.coerce.number().int().min(0).optional(),
  rounds: z.array(z.record(z.string(), z.any())).max(20).optional()
})

export const createInterviewSchema = z.object({
  candidateId: z.union([z.string(), z.number()]).optional(),
  candidateUid: z.string().trim().max(128).optional(),
  candidateEmail: z.string().trim().email().optional().or(z.literal('')),
  applicationId: z.union([z.string(), z.number()]).optional(),
  name: z.string().trim().optional(),
  role: z.string().trim().optional(),
  jobTitle: z.string().trim().optional(),
  company: z.string().trim().optional(),
  date: z.string().optional(),
  time: z.string().optional(),
  round: z.string().optional(),
  mode: z.string().optional(),
  duration: z.string().max(60).optional(),
  link: z.string().optional(),
  notes: z.string().max(2000).optional()
})

export const createAssessmentSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  type: z.string().optional(),
  employer: z.string().max(160).optional(),
  companyName: z.string().max(160).optional(),
  job: z.string().optional(),
  mins: z.coerce.number().min(5).max(300).optional(),
  totalMarks: z.coerce.number().min(1).optional(),
  cutoff: z.coerce.number().min(0).optional(),
  negativeMarking: z.union([z.string(), z.number()]).optional(),
  deadline: z.string().max(120).optional(),
  attempts: z.string().max(60).optional(),
  status: z.string().max(60).optional(),
  skills: z.array(z.string()).optional()
})

export const createMessageSchema = z.object({
  text: z.string().trim().min(1, 'Message text is required').max(4000),
  candidateId: z.union([z.string(), z.number()]).optional(),
  applicationId: z.union([z.string(), z.number()]).optional(),
  threadId: z.string().max(160).optional(),
  candidateUid: z.string().max(128).optional(),
  recipientUid: z.string().max(128).optional(),
  sender: z.enum(['recruiter', 'seeker', 'candidate', 'user']).optional(),
  senderName: z.string().max(120).optional()
})

export const createJobAlertSchema = z.object({
  title: z.string().trim().min(1, 'Alert title is required').max(140),
  keyword: z.string().max(120).optional(),
  location: z.string().max(120).optional(),
  jobType: z.string().optional(),
  workMode: z.string().optional(),
  minSalary: z.coerce.number().min(0).optional(),
  frequency: z.enum(['instant', 'daily', 'weekly']).optional(),
  channels: z.array(z.string()).optional()
})

export const createReviewSchema = z.object({
  company: z.string().trim().min(1, 'Company name is required').max(160),
  role: z.string().trim().min(1, 'Role is required').max(160),
  rating: z.coerce.number().min(1).max(5),
  reviewerName: z.string().trim().max(120).optional(),
  pros: z.string().trim().min(2, 'Pros are required').max(2000),
  cons: z.string().trim().min(2, 'Cons are required').max(2000),
  interviewDifficulty: z.enum(['Easy', 'Moderate', 'Hard']).optional(),
  interviewExperience: z.string().trim().min(2, 'Interview experience is required').max(3000),
  offerStatus: z.string().trim().max(80).optional()
})

export const createJobReportSchema = z.object({
  jobId: z.union([z.string().min(1), z.number()]),
  jobTitle: z.string().trim().max(160).optional(),
  company: z.string().trim().max(160).optional(),
  reason: z.string().trim().min(2, 'Report reason is required').max(200),
  details: z.string().max(2000).optional()
})

export const aiPromptSchema = z.object({
  prompt: z.string().trim().min(1, 'Prompt is required').max(2000)
})

export const createTicketSchema = z.object({
  category: z.string().trim().min(1).max(80).optional().default('General'),
  subject: z.string().trim().min(3, 'Ticket subject must be at least 3 characters').max(200),
  desc: z.string().trim().max(3000).optional(),
  details: z.string().trim().max(3000).optional(),
  relatedId: z.string().trim().max(100).optional()
})

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, 'Name cannot be empty').max(120).optional(),
  email: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
  headline: z.string().trim().max(180).optional(),
  city: z.string().trim().max(120).optional(),
  preferredLocations: z.string().trim().max(200).optional(),
  mobile: z.string().trim().max(30).optional(),
  phone: z.string().trim().max(30).optional(),
  about: z.string().trim().max(3000).optional(),
  skills: z.array(z.string().trim().max(80)).max(100).optional(),
  education: z.record(z.string(), z.any()).optional(),
  links: z.record(z.string(), z.any()).optional(),
  projects: z.array(z.record(z.string(), z.any())).max(50).optional(),
  experience: z.array(z.record(z.string(), z.any())).max(50).optional(),
  publicSlug: z.string().trim().max(120).optional(),
  aadhaarNumber: z.string().trim().max(20).optional()
})

export const updateCompanySchema = z.object({
  name: z.string().trim().min(2, 'Company name must be at least 2 characters').max(160).optional(),
  website: z.string().trim().max(300).optional(),
  industry: z.string().trim().max(120).optional(),
  size: z.string().trim().max(60).optional(),
  about: z.string().trim().max(4000).optional(),
  hrEmail: z.string().trim().email('Invalid HR email').optional().or(z.literal('')),
  office: z.string().trim().max(240).optional(),
  linkedin: z.string().trim().max(300).optional()
})

export const verifyCompanySchema = z.object({
  name: z.string().trim().min(2, 'Company name is required').max(160).optional(),
  website: z.string().trim().max(300).optional(),
  hrEmail: z.string().trim().email('Valid HR email is required').optional().or(z.literal('')),
  registrationNumber: z.string().trim().max(80).optional(),
  gstin: z.string().trim().max(40).optional(),
  linkedin: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(2000).optional(),
  documentName: z.string().trim().max(260).optional()
})

export const updateCompanySettingsSchema = z.object({
  workspaceName: z.string().trim().min(2).max(160).optional(),
  autoShortlistThreshold: z.coerce.number().min(0).max(100).optional(),
  defaultExpiryDays: z.coerce.number().refine((v) => [15, 30, 45, 60].includes(v), {
    message: 'defaultExpiryDays must be 15, 30, 45, or 60'
  }).optional(),
  notifyOnApply: z.boolean().optional(),
  notifyOnExpiry: z.boolean().optional(),
  timezone: z.string().trim().max(80).optional()
})

export const updateSubscriptionSchema = z.object({
  plan: z.enum(['Starter', 'Growth', 'Enterprise']),
  ownerUid: z.string().trim().min(1).optional(),
  companyOwnerUid: z.string().trim().min(1).optional()
})

export const createTeamMemberSchema = z.object({
  name: z.string().trim().min(2, 'Member name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid member email is required'),
  role: z.enum(['Admin', 'Recruiter', 'Interviewer', 'Reviewer']).optional().default('Reviewer'),
  access: z.string().trim().max(160).optional()
})

export const updateTeamMemberSchema = z.object({
  role: z.enum(['Admin', 'Recruiter', 'Interviewer', 'Reviewer']).optional(),
  access: z.string().trim().max(160).optional(),
  inviteStatus: z.enum(['Pending', 'Active', 'Revoked']).optional()
})

export const updateInterviewSchema = z.object({
  date: z.string().trim().max(80).optional(),
  time: z.string().trim().max(80).optional(),
  round: z.string().trim().max(120).optional(),
  mode: z.string().trim().max(60).optional(),
  duration: z.string().trim().max(60).optional(),
  link: z.string().trim().max(400).optional(),
  notes: z.string().trim().max(2000).optional(),
  status: z.enum(['Scheduled', 'Confirmed', 'Reschedule requested', 'Completed', 'Cancelled']).optional(),
  override: z.boolean().optional()
})

export const respondInterviewSchema = z.object({
  status: z.enum(['Confirmed', 'Reschedule requested', 'Scheduled']),
  candidateNote: z.string().trim().max(500).optional(),
  override: z.boolean().optional()
})

export const submitAssessmentSchema = z.object({
  testId: z.union([z.string().min(1), z.number()], { message: 'testId is required' }),
  testTitle: z.string().trim().max(200).optional(),
  answers: z.record(z.string(), z.any()).optional().default({}),
  code: z.string().max(50000).optional(),
  tabSwitches: z.coerce.number().min(0).max(500).optional().default(0),
  candidateName: z.string().trim().max(120).optional()
})

export const updateJobAlertSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  keyword: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
  jobType: z.string().trim().max(60).optional(),
  workMode: z.string().trim().max(60).optional(),
  minSalary: z.coerce.number().min(0).optional(),
  frequency: z.enum(['instant', 'daily', 'weekly']).optional(),
  channels: z.array(z.string()).optional(),
  active: z.boolean().optional()
})

export const toggleSavedJobSchema = z.object({
  jobId: z.union([z.string().min(1), z.number()], { message: 'Valid jobId is required' })
})

export const updateCandidateSchema = z.object({
  status: z.string().trim().min(1).max(60).optional(),
  notes: z.string().trim().max(2000).optional(),
  ai: z.coerce.number().min(0).max(100).optional()
})

export const updatePreferencesSchema = z.object({
  emailAlerts: z.boolean().optional(),
  inAppUpdates: z.boolean().optional(),
  interviewReminders: z.boolean().optional(),
  publicPortfolioVisible: z.boolean().optional(),
  allowRecruiterInvites: z.boolean().optional()
})

export const createReferralSchema = z.object({
  candidateName: z.string().trim().min(2, 'Candidate name is required').max(120).optional(),
  name: z.string().trim().min(2, 'Candidate name is required').max(120).optional(),
  candidateEmail: z.string().trim().email('Valid email is required').optional(),
  email: z.string().trim().email('Valid email is required').optional(),
  role: z.string().trim().min(2, 'Target role is required').max(120),
  jobId: z.union([z.string(), z.number()]).optional().nullable(),
  company: z.string().trim().max(160).optional()
}).refine((d) => Boolean(d.candidateName || d.name), {
  message: 'Candidate name is required'
}).refine((d) => Boolean(d.candidateEmail || d.email), {
  message: 'Candidate email is required'
})

export const createFaqSchema = z.object({
  category: z.string().trim().min(1).max(80).optional().default('General'),
  question: z.string().trim().min(5, 'FAQ question is required').max(300),
  answer: z.string().trim().min(5, 'FAQ answer is required').max(2000),
  audience: z.enum(['all', 'seeker', 'recruiter']).optional().default('all'),
  order: z.coerce.number().int().min(0).optional().default(0)
})

export const updateFaqSchema = z.object({
  category: z.string().trim().min(1).max(80).optional(),
  question: z.string().trim().min(5).max(300).optional(),
  answer: z.string().trim().min(5).max(2000).optional(),
  audience: z.enum(['all', 'seeker', 'recruiter']).optional(),
  order: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional()
})

export const updateCampusDriveSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  colleges: z.union([z.array(z.string()), z.string()]).optional(),
  targetRoles: z.union([z.array(z.string()), z.string()]).optional(),
  minCgpa: z.union([z.string(), z.number()]).optional(),
  maxBacklogs: z.union([z.string(), z.number()]).optional(),
  driveDate: z.string().optional(),
  mode: z.string().optional(),
  status: z.string().optional(),
  currentRound: z.string().max(120).optional(),
  registeredStudents: z.coerce.number().int().min(0).optional(),
  rounds: z.array(z.record(z.string(), z.any())).max(20).optional()
})
