import { Router } from 'express'
import { getApplications, createApplication, updateApplication } from '../controllers/applicationController.js'
import { optionalAuth, verifyFirebaseToken } from '../middleware/auth.js'

const router = Router()

router.get('/', optionalAuth, getApplications)
router.post('/', optionalAuth, createApplication)
router.put('/:id', verifyFirebaseToken, updateApplication)
router.patch('/:id', verifyFirebaseToken, updateApplication)

export default router
