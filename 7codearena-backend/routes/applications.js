import { Router } from 'express'
import { getApplications, createApplication, updateApplication } from '../controllers/applicationController.js'
import { PERMISSIONS } from '../config/permissions.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import recruiterMiddleware from '../middlewares/recruiterMiddleware.js'
import requirePermission from '../middlewares/requirePermissionMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { createApplicationSchema, updateApplicationStatusSchema } from '../validators/applicationValidator.js'

const router = Router()

router.get('/', userMiddleware, getApplications)
router.post('/', userMiddleware, validateBody(createApplicationSchema), createApplication)
router.put('/:id', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_UPDATE), validateBody(updateApplicationStatusSchema), updateApplication)
router.patch('/:id', recruiterMiddleware, requirePermission(PERMISSIONS.APPLICATION_UPDATE), validateBody(updateApplicationStatusSchema), updateApplication)

export default router
