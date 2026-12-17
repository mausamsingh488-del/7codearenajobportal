import { Router } from 'express'
import {
  getDashboard,
  getAdmins,
  updateAdminPermissions,
  changeUserRole,
  getAuditLogs
} from '../controllers/superAdminController.js'
import userMiddleware from '../middlewares/userMiddleware.js'
import superAdminMiddleware from '../middlewares/superAdminMiddleware.js'

const superAdminRoute = Router()

superAdminRoute.use(userMiddleware)
superAdminRoute.use(superAdminMiddleware)

superAdminRoute.get('/dashboard', getDashboard)
superAdminRoute.get('/audit-logs', getAuditLogs)
superAdminRoute.get('/admins', getAdmins)
superAdminRoute.patch('/admins/:userId/permissions', updateAdminPermissions)
superAdminRoute.patch('/users/:userId/role', changeUserRole)

export default superAdminRoute
