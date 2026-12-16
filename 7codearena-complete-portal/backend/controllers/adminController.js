import { z } from 'zod'
import { User } from '../models/index.js'
import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import { queryUsers, upsertUser, removeUser, getUserByUid } from '../utils/helpers.js'

const roleUpdateSchema = z.object({
  role: z.enum(['user', 'admin', 'superadmin'])
})

const statusUpdateSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'suspended'])
})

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
    if (req.user.uid === uid && role !== 'superadmin') {
      return res.status(400).json({ error: 'Cannot revoke your own superadmin role' })
    }

    const existing = await getUserByUid(User, uid)
    if (!existing) {
      return res.status(404).json({ error: 'User not found' })
    }

    const user = await upsertUser(User, uid, { role })

    if (isFirebaseConfigured && firebaseAuth) {
      try {
        await firebaseAuth.setCustomUserClaims(uid, {
          role,
          status: user.status
        })
      } catch (claimsErr) {
        console.warn('Could not sync custom claims to Firebase:', claimsErr.message)
      }
    }

    return res.json({ message: `Role updated to ${role}`, user })
  } catch (error) {
    console.error('Error in updateUserRole:', error)
    return res.status(500).json({ error: 'Failed to update user role', message: error.message })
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

    const user = await upsertUser(User, uid, { status })

    if (isFirebaseConfigured && firebaseAuth) {
      try {
        await firebaseAuth.setCustomUserClaims(uid, {
          role: user.role,
          status
        })
      } catch (claimsErr) {
        console.warn('Could not sync custom claims to Firebase:', claimsErr.message)
      }
    }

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

    await removeUser(User, uid)

    if (isFirebaseConfigured && firebaseAuth) {
      try {
        await firebaseAuth.deleteUser(uid)
      } catch (authErr) {
        console.warn('Notice: Firebase user deletion notice:', authErr.message)
      }
    }

    return res.json({ message: 'User deleted successfully', uid })
  } catch (error) {
    console.error('Error in deleteUser:', error)
    return res.status(500).json({ error: 'Failed to delete user', message: error.message })
  }
}
