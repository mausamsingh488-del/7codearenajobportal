import { z } from 'zod'
import { ALL_PERMISSIONS } from '../config/permissions.js'

export const updateRoleSchema = z.object({
  role: z.enum(['user', 'recruiter', 'admin', 'super_admin', 'superadmin'])
})

export const updatePermissionsSchema = z.object({
  permissions: z.array(z.string()).refine(
    (items) => items.every((permission) => ALL_PERMISSIONS.includes(permission)),
    { message: 'Invalid permissions provided' }
  )
})

export const updateStatusSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'suspended'])
})

export const generateCodesSchema = z.object({
  jobId: z.union([z.string().min(1), z.number()]).optional(),
  job: z.union([z.string().min(1), z.number()]).optional(),
  count: z.coerce.number().int().min(1).max(200).optional().default(1),
  expiresAt: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  issuedTo: z.string().optional().nullable()
}).refine((data) => Boolean(data.jobId || data.job), {
  message: 'jobId is required'
})

export const updateCodeSchema = z.object({
  expiresAt: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  issuedTo: z.string().optional().nullable(),
  isActive: z.boolean().optional()
})

export const verifyCodeSchema = z.object({
  jobId: z.union([z.string().min(1), z.number()]),
  code: z.string().trim().min(1, 'Eligibility code is required')
})

export const moderateJobSchema = z.object({
  action: z.enum(['approve', 'reject', 'pause', 'close', 'expire', 'pending']).optional(),
  status: z.enum(['Active', 'Open', 'Pending', 'Paused', 'Rejected', 'Closed', 'Expired']).optional(),
  expiryDurationDays: z.coerce.number().refine((v) => [15, 30, 45, 60].includes(v), {
    message: 'expiryDurationDays must be 15, 30, 45, or 60'
  }).optional(),
  isActive: z.boolean().optional(),
  reason: z.string().max(1000).optional(),
  deadline: z.string().optional(),
  verified: z.boolean().optional(),
  featured: z.boolean().optional(),
  override: z.boolean().optional()
})

export const moderateApplicationFlagSchema = z.object({
  reported: z.boolean().optional(),
  flaggedReason: z.string().max(1000).optional(),
  status: z.string().max(60).optional(),
  adminNotes: z.string().max(2000).optional(),
  override: z.boolean().optional()
})

export const moderateReportSchema = z.object({
  status: z.enum(['Under Review', 'Resolved', 'Dismissed']),
  resolutionNotes: z.string().max(1000).optional()
})

export const updateTicketAdminSchema = z.object({
  status: z.enum(['Open', 'In Progress', 'Resolved', 'Closed']),
  adminNotes: z.string().trim().max(2000).optional()
})

export const updatePlatformSettingsSchema = z.object({
  requireJobApproval: z.boolean().optional(),
  requireRecruiterApproval: z.boolean().optional(),
  defaultJobExpiryDays: z.coerce.number().refine((v) => [15, 30, 45, 60].includes(v), {
    message: 'defaultJobExpiryDays must be 15, 30, 45, or 60'
  }).optional(),
  maxActiveJobsPerRecruiter: z.coerce.number().int().min(1).max(500).optional(),
  allowPublicRegistration: z.boolean().optional(),
  maintenanceBanner: z.string().trim().max(500).optional()
})
