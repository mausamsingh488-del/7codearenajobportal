import { User, AuditLog } from '../models/index.js'
import { ALL_PERMISSIONS } from '../config/permissions.js'
import { isConnected } from '../config/db.js'
import {
  queryUsers,
  getUserByUid,
  upsertUser,
  getLocalCollection,
  recordAuditLog,
  cleanAll
} from '../utils/helpers.js'

// GET /superadmin/dashboard
export const getDashboard = async (_req, res, next) => {
  try {
    const [{ total: totalUsers }, { total: totalAdmins }, { total: totalSuperAdmins }] = await Promise.all([
      queryUsers(User, { role: 'user', limit: 1 }),
      queryUsers(User, { role: 'admin', limit: 1 }),
      queryUsers(User, { role: 'superadmin', limit: 1 })
    ])

    return res.json({
      success: true,
      data: {
        totalUsers,
        totalAdmins,
        totalSuperAdmins
      }
    })
  } catch (error) {
    return next(error)
  }
}

// GET /superadmin/audit-logs
export const getAuditLogs = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1)
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20))
    const skip = (page - 1) * limit
    const { action, search } = req.query

    if (isConnected) {
      try {
        const query = {}
        if (action && action !== 'all') query.action = action
        if (search) {
          query.$or = [
            { username: { $regex: search, $options: 'i' } },
            { emailId: { $regex: search, $options: 'i' } },
            { action: { $regex: search, $options: 'i' } },
            { ip: { $regex: search, $options: 'i' } }
          ]
        }

        const [logs, total] = await Promise.all([
          AuditLog.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
          AuditLog.countDocuments(query)
        ])

        return res.json({
          success: true,
          data: cleanAll(logs),
          pagination: {
            total,
            page,
            pages: Math.max(1, Math.ceil(total / limit))
          }
        })
      } catch {}
    }

    let logs = getLocalCollection('auditLogs')
    if (action && action !== 'all') {
      logs = logs.filter(l => l.action === action)
    }
    if (search) {
      const q = search.toLowerCase()
      logs = logs.filter(l =>
        (l.username || '').toLowerCase().includes(q) ||
        (l.emailId || '').toLowerCase().includes(q) ||
        (l.action || '').toLowerCase().includes(q) ||
        (l.ip || '').toLowerCase().includes(q)
      )
    }
    const total = logs.length
    return res.json({
      success: true,
      data: logs.slice(skip, skip + limit),
      pagination: {
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit))
      }
    })
  } catch (error) {
    return next(error)
  }
}

// GET /superadmin/admins
export const getAdmins = async (_req, res, next) => {
  try {
    const { users } = await queryUsers(User, { limit: 200 })
    const admins = users.map(u => ({
      ...u,
      _id: u._id || u.uid,
      username: u.username || u.name || (u.email ? u.email.split('@')[0] : 'user'),
      email: u.email || u.emailId || '',
      permissions: Array.isArray(u.permissions) ? u.permissions : []
    }))

    return res.json({
      success: true,
      admins
    })
  } catch (error) {
    return next(error)
  }
}

// PATCH /superadmin/admins/:userId/permissions
export const updateAdminPermissions = async (req, res, next) => {
  try {
    const { userId } = req.params
    const { permissions = [] } = req.body || {}

    if (!Array.isArray(permissions)) {
      return res.status(400).json({ success: false, message: 'Permissions must be an array' })
    }

    const invalidPermissions = permissions.filter(p => !ALL_PERMISSIONS.includes(p))
    if (invalidPermissions.length) {
      return res.status(400).json({
        success: false,
        message: 'Invalid permissions',
        invalidPermissions
      })
    }

    const target = await getUserByUid(User, userId)
    if (!target) {
      return res.status(404).json({ success: false, message: 'User not found' })
    }

    if (target.role !== 'admin') {
      return res.status(400).json({
        success: false,
        message: 'Permissions can only be managed for admins'
      })
    }

    const updated = await upsertUser(User, target.uid || userId, { permissions })

    await recordAuditLog(AuditLog, {
      user: req.user?._id || req.user?.uid,
      action: 'ADMIN_PERMISSIONS_UPDATED',
      emailId: req.user?.email || '',
      username: req.user?.username || req.user?.name || '',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { targetUser: target.email, permissions }
    })

    return res.json({
      success: true,
      message: 'Permissions updated',
      user: {
        _id: updated._id || updated.uid,
        uid: updated.uid,
        username: updated.username || updated.name,
        role: updated.role,
        permissions: updated.permissions || []
      }
    })
  } catch (error) {
    return next(error)
  }
}

// PATCH /superadmin/users/:userId/role
export const changeUserRole = async (req, res, next) => {
  try {
    const { userId } = req.params
    const { role } = req.body || {}

    const allowedRoles = ['user', 'admin', 'super_admin', 'superadmin']
    if (!allowedRoles.includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role' })
    }

    const user = await getUserByUid(User, userId)
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' })
    }

    const updates = { role }
    if (role !== 'admin') {
      updates.permissions = []
    }

    const updated = await upsertUser(User, user.uid || userId, updates)

    await recordAuditLog(AuditLog, {
      user: req.user?._id || req.user?.uid,
      action: 'USER_ROLE_CHANGED',
      emailId: req.user?.email || '',
      username: req.user?.username || req.user?.name || '',
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      metadata: { targetUser: user.email, previousRole: user.role, newRole: role }
    })

    return res.json({
      success: true,
      message: 'Role updated',
      user: {
        _id: updated._id || updated.uid,
        uid: updated.uid,
        username: updated.username || updated.name,
        role: updated.role,
        permissions: updated.permissions || []
      }
    })
  } catch (error) {
    return next(error)
  }
}
