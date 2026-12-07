import { Router } from 'express'
import {
  listUsers,
  getPendingCompanies,
  updateUserRole,
  updateUserStatus,
  deleteUser
} from '../controllers/adminController.js'
import { verifyFirebaseToken, requireRole } from '../middleware/auth.js'

const router = Router()

// All routes here strictly require superadmin role
router.use(verifyFirebaseToken)
router.use(requireRole('superadmin'))

router.get('/users', listUsers)
router.get('/pending-companies', getPendingCompanies)
router.patch('/users/:uid/role', updateUserRole)
router.patch('/users/:uid/status', updateUserStatus)
router.delete('/users/:uid', deleteUser)

export default router

