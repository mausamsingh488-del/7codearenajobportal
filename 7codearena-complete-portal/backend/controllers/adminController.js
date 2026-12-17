import { z } from 'zod'
import { User, AuditLog } from '../models/index.js'
import { ALL_PERMISSIONS } from '../config/permissions.js'
import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import {
  queryUsers,
  upsertUser,
  removeUser,
  getUserByUid,
  recordAuditLog
} from '../utils/helpers.js'
import { getAuditLogs as getSuperAdminAuditLogs, getDashboard as getSuperAdminDashboard } from './superAdminController.js'

const roleUpdateSchema = z.object({
  role: z.enum(['user', 'admin', 'superadmin', 'super_admin'])
})

const statusUpdateSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'suspended'])
})

const permissionsUpdateSchema = z.object({
  permissions: z.array(z.string())
})

// GET /api/admin/dashboard
export const getAdminDashboard = getSuperAdminDashboard

// GET /api/admin/audit-logs
export const getAdminAuditLogs = getSuperAdminAuditLogs

// GET /api/admin/users - List users with optional search and role filtering
export const listUsers = async (req, res) => {
  try {
    const { search = '', role, status, page = 1, limit = 50 } = req.query
    const skip = (parseInt(page, 10) - 1) * parseInt(limit, 10)

    const { users, total } = await queryUsers(User, {
      search,
      role,
      status,
      skip,
      limit: parseInt(limit, 10)
    })

    return res.json({
      users,
      pagination: {
        total,
        page: parseInt(page, 10),
        limit: parseInt(limit, 10),
        pages: Math.ceil(total / parseInt(limit, 10)) || 1
      }
    })
  } catch (error) {
    console.error('Error in listUsers:', error)
    return res.status(500).json({ error: 'Failed to fetch users', message: error.message })
  }
}

// GET /api/admin/pending-companies - List all pending company / admin signups
export const getPendingCompanies = async (req, res) => {
  try {
    const { users } = await queryUsers(User, { role: 'admin', status: 'pending', limit: 100 })
    return res.json({ pendingCompanies: users, count: users.length })
  } catch (error) {
    console.error('Error in getPendingCompanies:', error)
    return res.status(500).json({ error: 'Failed to fetch pending companies', message: error.message })
  }
}

// PATCH /api/admin/users/:uid/role - Change user role & update Firebase claim
export const updateUserRole = async (req, res) => {
  try {
    const { uid } = req.params
    const parseResult = roleUpdateSchema.safeParse(req.body)
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Invalid role', details: parseResult.error.flatten() })
    }

    const { role } = parseResult.data

    // Prevent removing superadmin status from oneself if you are the logged in superadmin
    if (req.user.uid === uid && role !== 'superadmin' && role !== 'super_admin') {
      return res.status(400).json({ error: 'Cannot revoke your own superadmin role' })
    }

    const existing = await getUserByUid(User, uid)
    if (!existing) {
      return res.status(404).json({ error: 'User not found' })
    }

    const updates = { role }
    if (role !== 'admin') {
      updates.permissions = []
    }
    const user = await upsertUser(User, existing.uid || uid, updates)

    if (isFirebaseConfigured && firebaseAuth) {
      try {
        await firebaseAuth.setCustomUserClaims(existing.uid || uid, {
          role,
          status: user.status
        })
      } catch (claimsErr) {
        console.warn('Could not sync custom claims to Firebase:', claimsErr.message)
      }
    }

    await recordAuditLog(AuditLog, {
      user: req.user?._id || req.user?.uid,
      action: 'USER_ROLE_CHANGED',
      emailId: req.user?.email || '',
      username: req.user?.username || req.user?.name || '',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { targetUid: existing.uid || uid, targetEmail: existing.email, role }
    })

    return res.json({ message: `Role updated to ${role}`, user })
  } catch (error) {
    console.error('Error in updateUserRole:', error)
    return res.status(500).json({ error: 'Failed to update user role', message: error.message })
  }
}

// PATCH /api/admin/users/:uid/permissions - Update granular admin permissions
export const updateUserPermissions = async (req, res) => {
  try {
    const { uid } = req.params
    const parseResult = permissionsUpdateSchema.safeParse(req.body)
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Invalid permissions payload', details: parseResult.error.flatten() })
    }

    const { permissions } = parseResult.data
    const invalidPermissions = permissions.filter(p => !ALL_PERMISSIONS.includes(p))
    if (invalidPermissions.length) {
      return res.status(400).json({ error: 'Invalid permissions', invalidPermissions })
    }

    const existing = await getUserByUid(User, uid)
    if (!existing) {
      return res.status(404).json({ error: 'User not found' })
    }
    if (existing.role !== 'admin') {
      return res.status(400).json({ error: 'Permissions can only be managed for admins' })
    }

    const user = await upsertUser(User, existing.uid || uid, { permissions })

    await recordAuditLog(AuditLog, {
      user: req.user?._id || req.user?.uid,
      action: 'ADMIN_PERMISSIONS_UPDATED',
      emailId: req.user?.email || '',
      username: req.user?.username || req.user?.name || '',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { targetUid: existing.uid || uid, permissions }
    })

    return res.json({ message: 'Permissions updated', user })
  } catch (error) {
    console.error('Error in updateUserPermissions:', error)
    return res.status(500).json({ error: 'Failed to update permissions', message: error.message })
  }
}

// PATCH /api/admin/users/:uid/status - Approve, Reject, or Suspend company/user
export const updateUserStatus = async (req, res) => {
  try {
    const { uid } = req.params
    const parseResult = statusUpdateSchema.safeParse(req.body)
    if (!parseResult.success) {
      return res.status(400).json({ error: 'Invalid status', details: parseResult.error.flatten() })
    }

    const { status } = parseResult.data

    // Prevent suspending yourself
    if (req.user.uid === uid && status === 'suspended') {
      return res.status(400).json({ error: 'Cannot suspend your own account' })
    }

    const existing = await getUserByUid(User, uid)
    if (!existing) {
      return res.status(404).json({ error: 'User not found' })
    }

    const user = await upsertUser(User, existing.uid || uid, { status })

    if (isFirebaseConfigured && firebaseAuth) {
      try {
        await firebaseAuth.setCustomUserClaims(existing.uid || uid, {
          role: user.role,
          status
        })
      } catch (claimsErr) {
        console.warn('Could not sync custom claims to Firebase:', claimsErr.message)
      }
    }

    await recordAuditLog(AuditLog, {
      user: req.user?._id || req.user?.uid,
      action: 'USER_STATUS_UPDATED',
      emailId: req.user?.email || '',
      username: req.user?.username || req.user?.name || '',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { targetUid: existing.uid || uid, targetEmail: existing.email, status }
    })

    return res.json({ message: `Account status updated to ${status}`, user })
  } catch (error) {
    console.error('Error in updateUserStatus:', error)
    return res.status(500).json({ error: 'Failed to update status', message: error.message })
  }
}

// DELETE /api/admin/users/:uid - Permanently remove user from DB and Firebase
export const deleteUser = async (req, res) => {
  try {
    const { uid } = req.params

    if (req.user.uid === uid) {
      return res.status(400).json({ error: 'Cannot delete your own superadmin account' })
    }

    const existing = await getUserByUid(User, uid)
    if (!existing) {
      return res.status(404).json({ error: 'User not found in database' })
    }

    await removeUser(User, existing.uid || uid)

    if (isFirebaseConfigured && firebaseAuth) {
      try {
        await firebaseAuth.deleteUser(existing.uid || uid)
      } catch (authErr) {
        console.warn('Notice: Firebase user deletion notice:', authErr.message)
      }
    }

    await recordAuditLog(AuditLog, {
      user: req.user?._id || req.user?.uid,
      action: 'USER_DELETED',
      emailId: req.user?.email || '',
      username: req.user?.username || req.user?.name || '',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { targetUid: existing.uid || uid, targetEmail: existing.email }
    })

    return res.json({ message: 'User deleted successfully', uid })
  } catch (error) {
    console.error('Error in deleteUser:', error)
    return res.status(500).json({ error: 'Failed to delete user', message: error.message })
  }
}
