import { Router } from 'express'
import {
  getJobs,
  getJobById,
  createJob,
  updateJob,
  deleteJob,
  renewJob,
  updateJobStatus,
  getExpiringJobs,
  getJobFilters,
  updateJobFilters,
  getRecommendedJobs,
  getSimilarJobs
} from '../controllers/jobController.js'
import { PERMISSIONS } from '../config/permissions.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import superAdminMiddleware from '../middlewares/superAdminMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import {
  createJobSchema,
  updateJobSchema,
  renewJobSchema,
  updateJobStatusSchema
} from '../validators/jobValidator.js'

const router = Router()

// Public job browsing & metadata (active & non-expired only unless authenticated recruiter/admin scope)
router.get('/filters', getJobFilters)
router.get('/metadata', getJobFilters)
router.get('/recommended', userMiddleware, getRecommendedJobs)
router.get('/expiring', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_READ), getExpiringJobs)
router.get('/', optionalAuth, getJobs)
router.get('/:id/similar', optionalAuth, getSimilarJobs)
router.get('/:id', optionalAuth, getJobById)

// Super Admin dynamic filter configuration
router.put('/filters', superAdminMiddleware, updateJobFilters)

// Recruiter / Admin / Super Admin CRUD, Expiry Renewal & Status Lifecycle
router.post('/', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_CREATE), validateBody(createJobSchema), createJob)
router.post('/:id(\\d+)/renew', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(renewJobSchema), renewJob)
router.patch('/:id(\\d+)/status', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(updateJobStatusSchema), updateJobStatus)
router.put('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(updateJobSchema), updateJob)
router.patch('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(updateJobSchema), updateJob)
router.delete('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_DELETE), deleteJob)

export default router
