import { verifyFirebaseToken } from '../middleware/auth.js'

// Ensures an authenticated user (user, admin, or superadmin) is attached to req.user
const userMiddleware = verifyFirebaseToken

export default userMiddleware
export { userMiddleware }
