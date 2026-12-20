import { verifyAuthToken, requireRole } from './authMiddleware.js'

const superAdminMiddleware = [verifyAuthToken, requireRole('superadmin', 'super_admin')]

export default superAdminMiddleware
export { superAdminMiddleware }
