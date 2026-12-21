import { Router } from 'express'
import { getCandidates, getCandidateById, updateCandidate } from '../controllers/candidateController.js'
import { PERMISSIONS } from '../config/permissions.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { updateCandidateSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_READ), getCandidates)
router.get('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_READ), getCandidateById)
router.put('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_UPDATE), validateBody(updateCandidateSchema), updateCandidate)
router.patch('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_UPDATE), validateBody(updateCandidateSchema), updateCandidate)

export default router
