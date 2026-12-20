import { Router } from 'express'
import { getCandidates, getCandidateById, updateCandidate } from '../controllers/candidateController.js'
import { PERMISSIONS } from '../config/permissions.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'

const router = Router()

router.get('/', optionalAuth, getCandidates)
router.get('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_READ), getCandidateById)
router.put('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_UPDATE), updateCandidate)
router.patch('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_UPDATE), updateCandidate)

export default router
