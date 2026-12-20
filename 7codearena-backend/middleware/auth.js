// Backward-compatible re-export shim; canonical auth middleware lives in ../middlewares/authMiddleware.js
export {
  verifyAuthToken,
  verifyFirebaseToken,
  requireRole,
  requireApprovedRecruiter,
  requireApprovedAdmin,
  optionalAuth
} from '../middlewares/authMiddleware.js'
