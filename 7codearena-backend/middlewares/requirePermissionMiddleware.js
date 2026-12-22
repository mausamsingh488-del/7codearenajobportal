import { getRoleDefaultPermissions } from '../config/permissions.js'
import { isRecruiterOrAdminRole, isSuperAdminRole } from '../config/roles.js'

/**
 * Permission middleware aligned with 7CodeArena-Backend-main/Src/middlewares/requirePermissionMiddleware.js
 * Super Admin has full access; explicit empty permissions (`[]`) are denied without bypass, and
 * missing permissions fall back strictly to explicit role defaults.
 */
export const requirePermission = (permission) => {
  return (req, res, next) => {
    const user = req.result || req.user
    if (!user) {
      return res.status(401).json({ success: false, error: 'Authentication required' })
    }

    if (isSuperAdminRole(user.role)) {
      return next()
    }

    if (!isRecruiterOrAdminRole(user.role)) {
      return res.status(403).json({ success: false, error: 'Recruiter or Admin privileges required' })
    }

    if (Array.isArray(user.permissions)) {
      if (user.permissions.length === 0 || !user.permissions.includes(permission)) {
        return res.status(403).json({
          success: false,
          error: 'Permission denied',
          requiredPermission: permission
        })
      }
      return next()
    }

    const defaults = getRoleDefaultPermissions(user.normalizedRole || user.role)
    if (!defaults.includes(permission)) {
      return res.status(403).json({
        success: false,
        error: 'Permission denied',
        requiredPermission: permission
      })
    }

    return next()
  }
}

export default requirePermission
