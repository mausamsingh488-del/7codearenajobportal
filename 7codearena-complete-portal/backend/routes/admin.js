import { Router } from 'express'
import {
  getAdminDashboard,
  getAdminAuditLogs,
  listUsers,
  getPendingCompanies,
  updateUserRole,
  updateUserPermissions,
  updateUserStatus,
  deleteUser
} from '../controllers/adminController.js'
import { verifyFirebaseToken, requireRole } from '../middleware/auth.js'

const router = Router()

// All routes here strictly require superadmin / super_admin role
router.use(verifyFirebaseToken)
router.use(requireRole('superadmin', 'super_admin'))

router.get('/dashboard', getAdminDashboard)
router.get('/audit-logs', getAdminAuditLogs)
router.get('/users', listUsers)
router.get('/pending-companies', getPendingCompanies)
router.patch('/users/:uid/role', updateUserRole)
router.patch('/users/:uid/permissions', updateUserPermissions)
router.patch('/users/:uid/status', updateUserStatus)
router.delete('/users/:uid', deleteUser)

export default router
