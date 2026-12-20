import { verifyAuthToken, requireApprovedRecruiter } from './authMiddleware.js'

// Allows approved Recruiter, approved Admin, or Super Admin
const recruiterMiddleware = [verifyAuthToken, requireApprovedRecruiter]

export default recruiterMiddleware
export { recruiterMiddleware }
