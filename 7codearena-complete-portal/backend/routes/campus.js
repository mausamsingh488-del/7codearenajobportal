import { Router } from 'express'
import { getCampusDrives, createCampusDrive, updateCampusDrive } from '../controllers/campusController.js'
import { PERMISSIONS } from '../config/permissions.js'
import { optionalAuth } from '../middlewares/authMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createCampusDriveSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', optionalAuth, getCampusDrives)
router.post('/', recruiterMiddleware, requirePermission(PERMISSIONS.CAMPUS_MANAGE), validateBody(createCampusDriveSchema), createCampusDrive)
router.patch('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.CAMPUS_MANAGE), updateCampusDrive)
router.put('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.CAMPUS_MANAGE), updateCampusDrive)

export default router
