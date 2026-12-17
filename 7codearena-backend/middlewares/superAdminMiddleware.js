import { verifyFirebaseToken, requireRole } from '../middleware/auth.js'

const superAdminMiddleware = [verifyFirebaseToken, requireRole('superadmin', 'super_admin')]

export default superAdminMiddleware
export { superAdminMiddleware }
