/**
 * Permission middleware aligned with 7CodeArena-Backend-main/Src/middlewares/requirePermissionMiddleware.js
 * Superadmin/super_admin has full access; approved admins with the requested permission (or legacy job-portal admins
 * without explicit permission scoping) are allowed.
 */
export const requirePermission = (permission) => {
  return (req, res, next) => {
    const user = req.result || req.user
    if (!user) {
      return res.status(401).json({ error: 'Authentication required' })
    }

    if (user.role === 'superadmin' || user.role === 'super_admin') {
      return next()
    }

    if (user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin privileges required' })
    }

    if (Array.isArray(user.permissions) && user.permissions.length > 0 && !user.permissions.includes(permission)) {
      return res.status(403).json({
        error: 'Permission denied',
        requiredPermission: permission
      })
    }

    return next()
  }
}

export default requirePermission
