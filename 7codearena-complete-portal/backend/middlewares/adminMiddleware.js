import { verifyAuthToken, requireApprovedAdmin, requireRole } from './authMiddleware.js'

// Preserves compatibility for job/eligibility/applicant endpoints shared by approved recruiters and admins
const adminMiddleware = [verifyAuthToken, requireApprovedAdmin]

// Strict admin-only guard (excludes standalone recruiters)
const adminOnlyMiddleware = [verifyAuthToken, requireRole('admin', 'super_admin', 'superadmin')]

export default adminMiddleware
export { adminMiddleware, adminOnlyMiddleware }
