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
import { verifyFirebaseToken, requireRole, requireApprovedAdmin } from '../middleware/auth.js'

const router = Router()

// Public: Dynamic database metadata & filter options
router.get('/filters', getJobFilters)
router.get('/metadata', getJobFilters)

// Public: Job browsing and search
router.get('/', getJobs)
router.get('/:id(\\d+)', getJobById)

// Protected: Superadmin filter config
router.put('/filters', verifyFirebaseToken, requireRole('superadmin'), updateJobFilters)

// Protected: Creating, updating, deleting jobs (Requires Approved Recruiter or Superadmin)
router.post('/', verifyFirebaseToken, requireApprovedAdmin, createJob)
router.put('/:id(\\d+)', verifyFirebaseToken, requireApprovedAdmin, updateJob)
router.patch('/:id(\\d+)', verifyFirebaseToken, requireApprovedAdmin, updateJob)
router.delete('/:id(\\d+)', verifyFirebaseToken, requireApprovedAdmin, deleteJob)

export default router
