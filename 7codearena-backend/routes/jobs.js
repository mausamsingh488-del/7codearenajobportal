import { Router } from 'express'
import { getJobs, getJobById, createJob, updateJob } from '../controllers/jobController.js'

const router = Router()

router.get('/', getJobs)
router.get('/:id(\\d+)', getJobById)
router.post('/', createJob)
router.put('/:id(\\d+)', updateJob)
router.patch('/:id(\\d+)', updateJob)

export default router
