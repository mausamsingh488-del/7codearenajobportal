import { Router } from 'express'
import {
  getJobs,
  getJobById,
  createJob,
  updateJob,
  deleteJob,
  getJobFilters,
  updateJobFilters
} from '../controllers/jobController.js'
import { PERMISSIONS } from '../config/permissions.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import superAdminMiddleware from '../middlewares/superAdminMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createJobSchema, updateJobSchema } from '../validators/jobValidator.js'

const router = Router()

// Public job browsing & metadata
router.get('/filters', getJobFilters)
router.get('/metadata', getJobFilters)
router.get('/', getJobs)
router.get('/:id(\\d+)', getJobById)

// Super Admin dynamic filter configuration
router.put('/filters', superAdminMiddleware, updateJobFilters)

// Recruiter / Admin / Super Admin CRUD
router.post('/', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_CREATE), validateBody(createJobSchema), createJob)
router.put('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(updateJobSchema), updateJob)
router.patch('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_UPDATE), validateBody(updateJobSchema), updateJob)
router.delete('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.JOB_DELETE), deleteJob)

export default router
