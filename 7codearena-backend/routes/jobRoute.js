import express from 'express'
import * as jobController from '../controllers/jobController.js'
import * as jobApplicationController from '../controllers/jobApplicationController.js'
import { PERMISSIONS } from '../config/permissions.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import upload from '../middlewares/uploadMiddleware.js'
import { validateBody } from '../validators/validate.js'
import {
  createJobSchema,
  updateJobSchema,
  renewJobSchema,
  updateJobStatusSchema
} from '../validators/jobValidator.js'
import { createApplicationSchema } from '../validators/applicationValidator.js'

const jobRouter = express.Router()

// Public & Authenticated Seeker Routes
jobRouter.get('/getalljobs', optionalAuth, jobController.getAllJobsMain)
jobRouter.get('/featured', optionalAuth, jobController.getFeaturedJobs)
jobRouter.get('/recommended', userMiddleware, jobController.getRecommendedJobs)
jobRouter.get('/search', optionalAuth, jobController.searchJobsMain)
jobRouter.get('/details/:id', optionalAuth, jobController.getJobDetailsMain)
jobRouter.get('/similar/:id', optionalAuth, jobController.getSimilarJobs)
jobRouter.get('/applied', userMiddleware, jobApplicationController.getAppliedJobs)
jobRouter.get('/saved', userMiddleware, jobController.getSavedJobsMain)
jobRouter.get('/referrals', userMiddleware, jobController.getReferralJobs)
jobRouter.get('/validate-battle-level/:jobId', userMiddleware, jobController.validateBattleArenaLevel)

jobRouter.post(
  '/apply/:id',
  userMiddleware,
  upload.fields([
    { name: 'resume', maxCount: 1 },
    { name: 'currentPhoto', maxCount: 1 }
  ]),
  (req, _res, next) => {
    req.body = { ...(req.body || {}), jobId: req.params.id }
    return next()
  },
  validateBody(createApplicationSchema),
  jobApplicationController.applyForJob
)

jobRouter.post('/save/:id', userMiddleware, jobController.saveJobMain)
jobRouter.delete('/unsave/:id', userMiddleware, jobController.unsaveJobMain)

// Approved Recruiter, Admin & Super Admin Routes
jobRouter.get('/admin/getalljobs', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_READ), jobController.getAllJobsForAdmin)
jobRouter.get('/admin/expiring', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_READ), jobController.getExpiringJobs)
jobRouter.get('/admin/analytics', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_READ), jobController.getAllJobsAnalytics)
jobRouter.get('/admin/analytics/:jobId', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_READ), jobController.getJobAnalytics)

jobRouter.post('/create', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_CREATE), validateBody(createJobSchema), jobController.createJob)
jobRouter.post('/renew/:id', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(renewJobSchema), jobController.renewJob)
jobRouter.patch('/status/:id', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(updateJobStatusSchema), jobController.updateJobStatus)
jobRouter.put('/update/:jobId', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(updateJobSchema), jobController.updateJob)
jobRouter.delete('/delete/:jobId', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_DELETE), jobController.deleteJob)
jobRouter.patch('/open/:id', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), jobController.openJob)
jobRouter.patch('/close/:id', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), jobController.closeJob)

// Parameterized job lookup must stay after all static prefixes
jobRouter.get('/:jobId', userMiddleware, jobController.getJobDetailsMain)

export default jobRouter
