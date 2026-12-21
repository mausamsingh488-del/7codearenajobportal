import React from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProtectedRoute({
  children,
  allowedRoles = ['recruiter', 'admin', 'superadmin'],
  requireApproved = false,
  redirectTo = null,
  onOpenAuth = null
}) {
  const location = useLocation()
  const { currentUser, userProfile, role, status, loading } = useAuth()

  const triggerAuth = (mode = 'login') => {
    if (typeof onOpenAuth === 'function') {
      onOpenAuth(mode, 'recruiter')
    } else {
      window.dispatchEvent(new CustomEvent('7ca-open-auth', { detail: { mode, defaultRole: 'recruiter' } }))
    }
  }

  if (loading) {
    return (
      <div className="auth-guard-card">
        <p className="muted">Authenticating recruiter session...</p>
      </div>
    )
  }

  if (!currentUser) {
    return (
      <div className="auth-guard-card">
        <span className="rc-badge info" style={{ marginBottom: 10 }}>Authentication Required</span>
        <h2>Sign In to Access Recruiter Command</h2>
        <p className="muted">Sign in with an authorized Recruiter, Admin, or Super Admin account.</p>
        <div className="auth-guard-actions">
          <button type="button" onClick={() => triggerAuth('login')} className="rc-btn primary">
            Sign In
          </button>
          <button type="button" onClick={() => triggerAuth('signup')} className="rc-btn">
            Register Company
          </button>
        </div>
      </div>
    )
  }

  if (status === 'suspended') {
    return (
      <div className="auth-guard-card">
        <span className="rc-badge bad" style={{ marginBottom: 10 }}>Account Suspended</span>
        <h2>Account Suspended</h2>
        <p className="muted">Your workspace access has been suspended by an administrator.</p>
      </div>
    )
  }

  if (allowedRoles.length > 0 && role !== 'superadmin' && role !== 'super_admin' && !allowedRoles.includes(role)) {
    const fallbackTarget = redirectTo || (role === 'recruiter' ? '/' : '/')
    if (role === 'recruiter' && location.pathname !== fallbackTarget) {
      return (
        <Navigate
          to={fallbackTarget}
          replace
          state={{ unauthorizedFrom: location.pathname, requiredRoles: allowedRoles }}
        />
      )
    }
    return (
      <div className="auth-guard-card">
        <span className="rc-badge bad" style={{ marginBottom: 10 }}>403 · Access Restricted</span>
        <h2>Employer Role Required</h2>
        <p className="muted">
          This section is reserved for <strong>{allowedRoles.join(' or ')}</strong> accounts. Current role: <strong>{role}</strong>.
        </p>
      </div>
    )
  }

  if (requireApproved && (role === 'admin' || role === 'recruiter') && status === 'pending') {
    return (
      <div className="auth-guard-card">
        <span className="rc-badge warn" style={{ marginBottom: 10 }}>Pending Approval</span>
        <h2>Company Verification Pending</h2>
        <p className="muted">
          Your company ({userProfile?.companyName || 'Organization'}) is awaiting Superadmin approval.
        </p>
        <div className="auth-guard-actions">
          <Link to="/company" className="rc-btn primary">Go to Company Profile</Link>
        </div>
      </div>
    )
  }

  return children
}
