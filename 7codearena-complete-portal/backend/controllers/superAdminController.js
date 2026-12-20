import { wrap } from '../utils/response.js'
import {
  getSuperAdminDashboardStats,
  fetchAuditLogs,
  listAllUsers,
  listPendingRecruitersAndCompanies,
  changeUserRole,
  updateAdminOrRecruiterPermissions,
  updateUserApprovalStatus
} from '../services/adminService.js'

// GET /superadmin/dashboard
export const getDashboard = wrap(async (_req, res) => {
  const data = await getSuperAdminDashboardStats()
  return res.json({ success: true, data })
})

// GET /superadmin/audit-logs
export const getAuditLogs = wrap(async (req, res) => {
  const { page, limit, action, search } = req.query
  const result = await fetchAuditLogs({ page, limit, action, search })
  return res.json({ success: true, ...result })
})

// GET /superadmin/admins
export const getAdmins = wrap(async (_req, res) => {
  const { users } = await listAllUsers({ limit: 500 })
  const admins = users.map((u) => ({
    _id: u._id || u.uid,
    uid: u.uid,
    username: u.username || u.name,
    email: u.email || u.emailId,
    role: u.role,
    status: u.status,
    recruiterStatus: u.recruiterStatus,
    companyName: u.companyName,
    permissions: Array.isArray(u.permissions) ? u.permissions : [],
    createdAt: u.createdAt
  }))
  return res.json({ success: true, admins })
})

// GET /superadmin/companies/pending
export const getPendingCompanies = wrap(async (_req, res) => {
  const pendingCompanies = await listPendingRecruitersAndCompanies()
  return res.json({ success: true, pendingCompanies })
})

// PATCH /superadmin/admins/:userId/permissions
export const updateAdminPermissions = wrap(async (req, res) => {
  const { userId } = req.params
  const { permissions = [] } = req.validatedBody || req.body || {}
  const updated = await updateAdminOrRecruiterPermissions(userId, permissions, req)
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
})

// PATCH /superadmin/users/:userId/role
export const changeRole = wrap(async (req, res) => {
  const { userId } = req.params
  const { role } = req.validatedBody || req.body || {}
  const updated = await changeUserRole(userId, role, req.user, req)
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
})

export const changeUserRoleController = changeRole
export { changeRole as changeUserRole }

// PATCH /superadmin/users/:userId/status
export const updateCompanyOrUserStatus = wrap(async (req, res) => {
  const { userId } = req.params
  const { status } = req.validatedBody || req.body || {}
  const updated = await updateUserApprovalStatus(userId, status, req.user, req)
  return res.json({
    success: true,
    message: `Account status updated to ${status}`,
    user: updated
  })
})
