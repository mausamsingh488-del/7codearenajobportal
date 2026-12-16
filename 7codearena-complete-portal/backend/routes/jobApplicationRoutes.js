import express from 'express'
import * as jobApplicationController from '../controllers/jobApplicationController.js'
import upload from '../middlewares/uploadMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import adminMiddleware from '../middlewares/adminMiddleware.js'

const router = express.Router()

/*
|--------------------------------------------------------------------------
| USER ROUTES
|--------------------------------------------------------------------------
*/

/**
 * Apply for a job
 * POST /job/application/apply
 */
router.post(
  '/apply',
  userMiddleware,
  upload.fields([
    { name: 'resume', maxCount: 1 },
    { name: 'currentPhoto', maxCount: 1 }
  ]),
  jobApplicationController.applyForJob
)

/**
 * Get all jobs applied by logged-in user
 * GET /job/application/applied
 */
router.get('/applied', userMiddleware, jobApplicationController.getAppliedJobs)

/**
 * Check whether logged-in user has already applied for a job
 * GET /job/application/check/:jobId
 */
router.get('/check/:jobId', userMiddleware, jobApplicationController.checkApplication)

/*
|--------------------------------------------------------------------------
| APPLICATION / JOB ROUTES (ADMIN)
|--------------------------------------------------------------------------
*/

/**
 * Get all applications for a specific job
 * GET /job/application/job/:jobId
 */
router.get('/job/:jobId', adminMiddleware, jobApplicationController.getApplicationsByJob)

/**
 * Update application status
 * PUT /job/application/:applicationId/status
 */
router.put('/:applicationId/status', adminMiddleware, jobApplicationController.updateApplicationStatus)

/*
|--------------------------------------------------------------------------
| ADMIN ROUTES
|--------------------------------------------------------------------------
*/

/**
 * Get all applications (paginated / filtered)
 * GET /job/application/admin/all
 */
router.get('/admin/all', adminMiddleware, jobApplicationController.getAllApplications)

/**
 * Get application statistics
 * GET /job/application/admin/stats
 */
router.get('/admin/stats', adminMiddleware, jobApplicationController.getApplicationStats)

/**
 * Get applications for a specific job (admin alias)
 * GET /job/application/admin/job/:jobId
 */
router.get('/admin/job/:jobId', adminMiddleware, jobApplicationController.getApplicationsByJob)

/**
 * Update application status (admin alias)
 * PUT /job/application/admin/:applicationId/status
 */
router.put('/admin/:applicationId/status', adminMiddleware, jobApplicationController.updateApplicationStatus)

/**
 * Delete any application
 * DELETE /job/application/admin/:applicationId
 */
router.delete('/admin/:applicationId', adminMiddleware, jobApplicationController.deleteAdminApplication)

/*
|--------------------------------------------------------------------------
| SINGLE APPLICATION USER ROUTES (placed after static prefixes)
|--------------------------------------------------------------------------
*/

/**
 * Get a single application
 * GET /job/application/:applicationId
 */
router.get('/:applicationId', userMiddleware, jobApplicationController.getApplicationById)

/**
 * Delete own application
 * DELETE /job/application/:applicationId
 */
router.delete('/:applicationId', userMiddleware, jobApplicationController.deleteApplication)

export default router
