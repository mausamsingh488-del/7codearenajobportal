/**
 * Unified Role-Based Access Control (RBAC) constants and helpers
 * Aligned with Seven Code Arena main platform + Recruiter & Job Seeker roles.
 */

export const ROLES = {
  SUPER_ADMIN: 'super_admin',
  SUPERADMIN_ALIAS: 'superadmin',
  ADMIN: 'admin',
  RECRUITER: 'recruiter',
  JOB_SEEKER: 'user'
}

export const ALL_ROLES = [
  ROLES.JOB_SEEKER,
  ROLES.RECRUITER,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
  ROLES.SUPERADMIN_ALIAS
]

export const ACCOUNT_STATUSES = ['pending', 'approved', 'rejected', 'suspended']

export function normalizeRole(role) {
  const value = String(role || ROLES.JOB_SEEKER).trim().toLowerCase()
  if (value === 'superadmin' || value === 'super_admin') return ROLES.SUPER_ADMIN
  if (value === 'admin') return ROLES.ADMIN
  if (value === 'recruiter') return ROLES.RECRUITER
  return ROLES.JOB_SEEKER
}

export function isSuperAdminRole(role) {
  const normalized = normalizeRole(role)
  return normalized === ROLES.SUPER_ADMIN
}

export function isAdminRole(role) {
  const normalized = normalizeRole(role)
  return normalized === ROLES.ADMIN || normalized === ROLES.SUPER_ADMIN
}

export function isRecruiterOrAdminRole(role) {
  const normalized = normalizeRole(role)
  return normalized === ROLES.RECRUITER || normalized === ROLES.ADMIN || normalized === ROLES.SUPER_ADMIN
}

export function isAllowedRole(userRole, allowedRoles = []) {
  const normalizedUserRole = normalizeRole(userRole)
  if (normalizedUserRole === ROLES.SUPER_ADMIN) return true
  return allowedRoles.some((allowed) => normalizeRole(allowed) === normalizedUserRole)
}

export function getApprovalState(user) {
  const status = String(user?.recruiterStatus && user.recruiterStatus !== 'none'
    ? user.recruiterStatus
    : (user?.status || 'approved')).toLowerCase()
  return status
}
