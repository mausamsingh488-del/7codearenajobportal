import express from 'express'
import * as jobApplicationController from '../controllers/jobApplicationController.js'
import { PERMISSIONS } from '../config/permissions.js'
import upload from '../middlewares/uploadMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createApplicationSchema, updateApplicationStatusSchema } from '../validators/applicationValidator.js'

const router = express.Router()

// Authenticated Job Seeker Routes
router.post(
  '/apply',
  userMiddleware,
  upload.fields([
    { name: 'resume', maxCount: 1 },
    { name: 'currentPhoto', maxCount: 1 }
  ]),
  validateBody(createApplicationSchema),
  jobApplicationController.applyForJob
)

router.get('/applied', userMiddleware, jobApplicationController.getAppliedJobs)
router.get('/check/:jobId', userMiddleware, jobApplicationController.checkApplication)

// Recruiter / Admin / Super Admin Static Sub-routes (placed before /:applicationId)
router.get('/admin/all', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_READ), jobApplicationController.getAllApplications)
router.get('/admin/stats', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_READ), jobApplicationController.getApplicationStats)
router.get('/admin/job/:jobId', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_READ), jobApplicationController.getApplicationsByJob)
router.put('/admin/:applicationId/status', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_UPDATE), validateBody(updateApplicationStatusSchema), jobApplicationController.updateApplicationStatus)
router.delete('/admin/:applicationId', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_DELETE), jobApplicationController.deleteAdminApplication)

router.get('/job/:jobId', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_READ), jobApplicationController.getApplicationsByJob)
router.put('/:applicationId/status', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_UPDATE), validateBody(updateApplicationStatusSchema), jobApplicationController.updateApplicationStatus)

// Single Application Operations (Owner or Recruiter/Admin)
router.patch('/:applicationId/withdraw', userMiddleware, jobApplicationController.withdrawApplication)
router.get('/:applicationId', userMiddleware, jobApplicationController.getApplicationById)
router.delete('/:applicationId', userMiddleware, jobApplicationController.deleteApplication)

export default router
