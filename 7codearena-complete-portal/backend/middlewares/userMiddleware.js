import { verifyAuthToken } from './authMiddleware.js'

// Ensures an authenticated user (Job Seeker, Recruiter, Admin, or Super Admin) is attached
const userMiddleware = [verifyAuthToken]

export default userMiddleware
export { userMiddleware }
