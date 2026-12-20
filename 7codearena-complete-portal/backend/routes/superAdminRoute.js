import express from 'express'
import {
  getDashboard,
  getAdmins,
  getAuditLogs,
  getPendingCompanies,
  updateAdminPermissions,
  changeUserRole,
  updateCompanyOrUserStatus
} from '../controllers/superAdminController.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import superAdminMiddleware from '../middlewares/superAdminMiddleware.js'
import { validateBody } from '../validators/validate.js'
import { updatePermissionsSchema, updateRoleSchema, updateStatusSchema } from '../validators/adminValidator.js'

const superAdminRoute = express.Router()

superAdminRoute.use(userMiddleware)
superAdminRoute.use(superAdminMiddleware)

superAdminRoute.get('/dashboard', getDashboard)
superAdminRoute.get('/audit-logs', getAuditLogs)
superAdminRoute.get('/admins', getAdmins)
superAdminRoute.get('/companies/pending', getPendingCompanies)
superAdminRoute.patch('/admins/:userId/permissions', validateBody(updatePermissionsSchema), updateAdminPermissions)
superAdminRoute.patch('/users/:userId/role', validateBody(updateRoleSchema), changeUserRole)
superAdminRoute.patch('/users/:userId/status', validateBody(updateStatusSchema), updateCompanyOrUserStatus)

export default superAdminRoute
