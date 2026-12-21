import { Router } from 'express'
import {
  getAdminDashboard,
  getAdminAuditLogs,
  listUsers,
  getPendingCompanies,
  getAdminJobs,
  moderateJob,
  triggerJobExpirySweep,
  getExpirySchedulerHealth,
  getAdminRecruiters,
  getAdminJobSeekers,
  moderateApplication,
  updateReportStatus,
  getAnalytics,
  updateUserRole,
  updateUserPermissions,
  updateUserStatus,
  deleteUser
} from '../controllers/adminController.js'
import { adminOnlyMiddleware } from '../middlewares/adminMiddleware.js'
import superAdminMiddleware from '../middlewares/superAdminMiddleware.js'
import { validateBody } from '../validators/validate.js'
import {
  moderateApplicationFlagSchema,
  moderateJobSchema,
  moderateReportSchema,
  updatePermissionsSchema,
  updateRoleSchema,
  updateStatusSchema
} from '../validators/adminValidator.js'

const router = Router()

// Centralized Job Management Admin routes: strictly Admin or Super Admin (blocks Recruiters & Seekers)
router.use(adminOnlyMiddleware)

router.get('/dashboard', getAdminDashboard)
router.get('/analytics', getAnalytics)
router.get('/audit-logs', getAdminAuditLogs)
router.get('/users', listUsers)
router.get('/pending-companies', getPendingCompanies)
router.get('/jobs', getAdminJobs)
router.get('/jobs/scheduler-status', getExpirySchedulerHealth)
router.post('/jobs/run-expiry-sweep', triggerJobExpirySweep)
router.patch('/jobs/:jobId/moderate', validateBody(moderateJobSchema), moderateJob)
router.get('/recruiters', getAdminRecruiters)
router.get('/job-seekers', getAdminJobSeekers)
router.patch('/applications/:applicationId/moderate', validateBody(moderateApplicationFlagSchema), moderateApplication)
router.patch('/reports/:reportId', validateBody(moderateReportSchema), updateReportStatus)
router.patch('/users/:uid/status', validateBody(updateStatusSchema), updateUserStatus)

// High-privilege Governance: strictly Super Admin only
router.patch('/users/:uid/role', superAdminMiddleware, validateBody(updateRoleSchema), updateUserRole)
router.patch('/users/:uid/permissions', superAdminMiddleware, validateBody(updatePermissionsSchema), updateUserPermissions)
router.delete('/users/:uid', superAdminMiddleware, deleteUser)

export default router
