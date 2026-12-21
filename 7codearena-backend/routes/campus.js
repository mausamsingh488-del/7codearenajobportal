import { Router } from 'express'
import { getCampusDrives, createCampusDrive, updateCampusDrive } from '../controllers/campusController.js'
import { PERMISSIONS } from '../config/permissions.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createCampusDriveSchema, updateCampusDriveSchema } from '../validators/portalValidator.js'

const router = Router()

router.get('/', userMiddleware, getCampusDrives)
router.post('/', recruiterMiddleware, requirePermission(PERMISSIONS.CAMPUS_MANAGE), validateBody(createCampusDriveSchema), createCampusDrive)
router.patch('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.CAMPUS_MANAGE), validateBody(updateCampusDriveSchema), updateCampusDrive)
router.put('/:id(\\d+)', recruiterMiddleware, requirePermission(PERMISSIONS.CAMPUS_MANAGE), validateBody(updateCampusDriveSchema), updateCampusDrive)

export default router
