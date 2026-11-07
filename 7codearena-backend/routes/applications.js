import { Router } from 'express'
import { getApplications, createApplication, updateApplication } from '../controllers/applicationController.js'

const router = Router()

router.get('/', getApplications)
router.post('/', createApplication)
router.put('/:id', updateApplication)
router.patch('/:id', updateApplication)

export default router
