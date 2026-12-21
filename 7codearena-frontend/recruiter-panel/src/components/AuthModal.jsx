import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext.jsx'

export default function AuthModal({ isOpen, onClose, initialMode = 'login', defaultRole = 'recruiter' }) {
  const { login, signup, loginWithGoogle, resetPassword, authError } = useAuth()
  const [mode, setMode] = useState(initialMode)
  const [role, setRole] = useState(defaultRole)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode || 'login')
      setRole(defaultRole || 'recruiter')
      setErrorMessage('')
      setSuccessMessage('')
    }
  }, [isOpen, initialMode, defaultRole])

  useEffect(() => {
    if (!isOpen) return undefined
    const onEsc = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    setLoading(true)
    try {
      if (mode === 'signup') {
        if (!name.trim()) throw new Error('Please enter your full name')
        if ((role === 'recruiter' || role === 'admin') && !companyName.trim()) {
          throw new Error('Please enter your company or organization name')
        }
        if (password.length < 6) throw new Error('Password must be at least 6 characters')
        await signup({ email, password, name, role, companyName })
        onClose()
      } else if (mode === 'login') {
        await login({ email, password })
        onClose()
      } else if (mode === 'forgot') {
        await resetPassword(email)
        setSuccessMessage('Password reset link sent to your email.')
      }
    } catch (err) {
      setErrorMessage(err.message || 'Authentication failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-modal-overlay" role="dialog" aria-modal="true" aria-label="Recruiter Authentication" onClick={onClose}>
      <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} className="auth-close-btn" aria-label="Close modal">✕</button>
        <div className="auth-modal-header">
          <div className="auth-eyebrow">
            <span className="rc-brand-mark" style={{ width: 22, height: 22, fontSize: 11 }}>7C</span>
            <span>7CODEARENA RECRUITER AUTH</span>
          </div>
          <h2>{mode === 'login' ? 'Recruiter Sign In' : mode === 'signup' ? 'Register Employer Account' : 'Reset Password'}</h2>
        </div>

        {(errorMessage || authError) && <div className="auth-alert bad" role="alert">{errorMessage || authError}</div>}
        {successMessage && <div className="auth-alert ok" role="status">{successMessage}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'signup' && (
            <>
              <label className="auth-field">
                <span>Full Name</span>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="auth-input" />
              </label>
              <label className="auth-field">
                <span>Company / Organization</span>
                <input type="text" required value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="auth-input" />
              </label>
            </>
          )}
          <label className="auth-field">
            <span>Work Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="auth-input" />
          </label>
          {mode !== 'forgot' && (
            <label className="auth-field">
              <span>Password</span>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="auth-input" />
            </label>
          )}
          <button type="submit" disabled={loading} className="rc-btn primary auth-submit-btn">
            {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : mode === 'signup' ? 'Create Account' : 'Send Reset Link'}
          </button>
          {mode !== 'forgot' && (
            <button type="button" onClick={() => loginWithGoogle('recruiter', companyName).then(onClose)} className="auth-google-btn">
              Continue with Google
            </button>
          )}
        </form>

        <div className="auth-footer-switch">
          {mode === 'login' ? (
            <button type="button" onClick={() => setMode('signup')} className="auth-link-btn">Register new recruiter workspace</button>
          ) : (
            <button type="button" onClick={() => setMode('login')} className="auth-link-btn">Back to Sign In</button>
          )}
        </div>
      </div>
    </div>
  )
}
