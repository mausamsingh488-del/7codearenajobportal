import { Router } from 'express'
import {
  getJobs,
  getJobById,
  createJob,
  updateJob,
  getJobFilters,
  updateJobFilters
} from '../controllers/jobController.js'

const router = Router()

// Dynamic database metadata & filter options
router.get('/filters', getJobFilters)
router.get('/metadata', getJobFilters)
router.put('/filters', updateJobFilters)

router.get('/', getJobs)
router.get('/:id(\\d+)', getJobById)
router.post('/', createJob)
router.put('/:id(\\d+)', updateJob)
router.patch('/:id(\\d+)', updateJob)

export default router
