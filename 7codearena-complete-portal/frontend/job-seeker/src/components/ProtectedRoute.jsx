import React from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProtectedRoute({
  children,
  allowedRoles = [],
  requireVerifiedEmail = false,
  requireApproved = false,
  onOpenAuth = () => {}
}) {
  const { currentUser, userProfile, role, status, loading, resendVerificationEmail } = useAuth()
  const [resendStatus, setResendStatus] = React.useState('')

  if (loading) {
    return (
      <div className="auth-guard-card">
        <p className="muted">Authenticating session...</p>
      </div>
    )
  }

  if (!currentUser) {
    return (
      <div className="auth-guard-card">
        <span className="rc-badge info" style={{ marginBottom: 10 }}>Authentication Required</span>
        <h2>Sign In to Continue</h2>
        <p className="muted">You must be signed in to access this workspace of 7CodeArena.</p>
        <div className="auth-guard-actions">
          <button type="button" onClick={() => onOpenAuth('login')} className="rc-btn primary">
            Sign In to Continue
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
        <p className="muted">Your account has been suspended by an administrator. Contact support@7codearena.com if needed.</p>
      </div>
    )
  }

  if (requireVerifiedEmail && !currentUser.emailVerified) {
    const handleResend = async () => {
      try {
        await resendVerificationEmail()
        setResendStatus('Verification email sent! Check your inbox.')
      } catch {
        setResendStatus('Failed to send verification email. Try again later.')
      }
    }

    return (
      <div className="auth-guard-card">
        <span className="rc-badge warn" style={{ marginBottom: 10 }}>Verification Required</span>
        <h2>Email Verification Needed</h2>
        <p className="muted">We sent a verification link to <strong>{currentUser.email}</strong>.</p>
        <div className="auth-guard-actions">
          <button type="button" onClick={handleResend} className="rc-btn primary">
            Resend Verification Email
          </button>
        </div>
        {resendStatus && <p className="muted" style={{ marginTop: 8 }}>{resendStatus}</p>}
      </div>
    )
  }

  if (allowedRoles.length > 0 && role !== 'superadmin' && role !== 'super_admin' && !allowedRoles.includes(role)) {
    return (
      <div className="auth-guard-card">
        <span className="rc-badge bad" style={{ marginBottom: 10 }}>403 · Access Restricted</span>
        <h2>Access Restricted</h2>
        <p className="muted">
          This section is reserved for <strong>{allowedRoles.join(' or ')}</strong> accounts. Your current role is <strong>{role}</strong>.
        </p>
        <div className="auth-guard-actions">
          <Link to="/" className="rc-btn primary">Return to Home</Link>
        </div>
      </div>
    )
  }

  if (requireApproved && (role === 'admin' || role === 'recruiter') && status === 'pending') {
    return (
      <div className="auth-guard-card">
        <span className="rc-badge warn" style={{ marginBottom: 10 }}>Pending Approval</span>
        <h2>Company Verification Pending</h2>
        <p className="muted">
          Your company account ({userProfile?.companyName || 'Organization'}) is awaiting Superadmin approval.
        </p>
      </div>
    )
  }

  return children
}
