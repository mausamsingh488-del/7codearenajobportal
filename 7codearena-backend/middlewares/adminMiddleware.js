import { verifyFirebaseToken, requireApprovedAdmin } from '../middleware/auth.js'

// Chain Firebase token verification + approved recruiter/admin/superadmin check
const adminMiddleware = [verifyFirebaseToken, requireApprovedAdmin]

export default adminMiddleware
export { adminMiddleware }
