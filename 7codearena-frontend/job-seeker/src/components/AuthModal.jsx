import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useScrollLock } from '../utils/scrollLock.js'

export default function AuthModal({ isOpen, onClose, initialMode = 'login', defaultRole = 'user' }) {
  const { login, signup, loginWithGoogle, resetPassword, authError } = useAuth()
  useScrollLock(isOpen)

  const [mode, setMode] = useState(initialMode) // 'login' | 'signup' | 'forgot'
  const [role, setRole] = useState(defaultRole) // 'user' | 'recruiter'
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
      setRole(defaultRole || 'user')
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

  const resetForm = () => {
    setName('')
    setEmail('')
    setPassword('')
    setCompanyName('')
    setErrorMessage('')
    setSuccessMessage('')
  }

  const handleClose = () => {
    resetForm()
    onClose()
  }

  const handleModeSwitch = (newMode) => {
    resetForm()
    setMode(newMode)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMessage('')
    setSuccessMessage('')
    setLoading(true)

    try {
      if (mode === 'signup') {
        const isEmployerRole = role === 'recruiter' || role === 'admin'
        if (!name.trim()) throw new Error('Please enter your full name')
        if (isEmployerRole && !companyName.trim()) throw new Error('Please enter your company or organization name')
        if (password.length < 6) throw new Error('Password must be at least 6 characters')

        await signup({
          email,
          password,
          name,
          role,
          companyName: isEmployerRole ? companyName : undefined
        })
        handleClose()
      } else if (mode === 'login') {
        await login({ email, password })
        handleClose()
      } else if (mode === 'forgot') {
        await resetPassword(email)
        setSuccessMessage('Password reset link sent to your email. Please check your inbox.')
      }
    } catch (err) {
      setErrorMessage(err.message || 'Authentication failed. Please check your credentials.')
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleAuth = async () => {
    setErrorMessage('')
    setLoading(true)
    try {
      const isEmployerRole = role === 'recruiter' || role === 'admin'
      await loginWithGoogle(role, isEmployerRole ? companyName : undefined)
      handleClose()
    } catch (err) {
      setErrorMessage(err.message || 'Google sign-in was cancelled or failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-modal-overlay" role="dialog" aria-modal="true" aria-label="7CodeArena Authentication" onClick={handleClose}>
      <div className="auth-modal-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={handleClose} className="auth-close-btn" aria-label="Close modal">
          ✕
        </button>

        <div className="auth-modal-header">
          <div className="auth-eyebrow">
            <span className="rc-brand-mark" style={{ width: 22, height: 22, fontSize: 11 }}>7C</span>
            <span>7CODEARENA AUTHENTICATION</span>
          </div>
          <h2>
            {mode === 'login' && 'Welcome Back'}
            {mode === 'signup' && 'Create Arena Account'}
            {mode === 'forgot' && 'Reset Your Password'}
          </h2>
          <p className="muted">
            {mode === 'login' && 'Access coding challenges, verified jobs, and applications.'}
            {mode === 'signup' && 'Choose your 7CodeArena role to unlock your workspace.'}
            {mode === 'forgot' && 'Enter your email to receive a secure recovery link.'}
          </p>
        </div>

        {mode === 'signup' && (
          <div className="auth-role-tabs" role="tablist" aria-label="Account Role">
            <button
              type="button"
              role="tab"
              aria-selected={role === 'user'}
              onClick={() => setRole('user')}
              className={`auth-role-btn ${role === 'user' ? 'active' : ''}`}
            >
              Job Seeker
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={role === 'recruiter' || role === 'admin'}
              onClick={() => setRole('recruiter')}
              className={`auth-role-btn ${role === 'recruiter' || role === 'admin' ? 'active' : ''}`}
            >
              Recruiter / Hiring
            </button>
          </div>
        )}

        {mode !== 'forgot' && (
          <div>
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={loading}
              className="auth-google-btn"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              </svg>
              <span>Continue with Google</span>
            </button>
            <div className="auth-divider"><span>Or continue with email</span></div>
          </div>
        )}

        {(errorMessage || authError) && (
          <div className="auth-alert bad" role="alert">
            {errorMessage || authError}
          </div>
        )}

        {successMessage && (
          <div className="auth-alert ok" role="status">
            {successMessage}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          {mode === 'signup' && (
            <label className="auth-field">
              <span>Full Name</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mausam Singh"
                className="auth-input"
              />
            </label>
          )}

          {mode === 'signup' && (role === 'recruiter' || role === 'admin') && (
            <label className="auth-field">
              <span>Company / Organization</span>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. 7CodeArena Technologies"
                className="auth-input"
              />
              <small className="muted">Recruiter accounts unlock job posting after verification.</small>
            </label>
          )}

          <label className="auth-field">
            <span>Email Address</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="auth-input"
            />
          </label>

          {mode !== 'forgot' && (
            <div className="auth-field">
              <div className="auth-field-row">
                <span>Password</span>
                {mode === 'login' && (
                  <button type="button" onClick={() => handleModeSwitch('forgot')} className="auth-link-btn">
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="auth-input"
              />
            </div>
          )}

          <button type="submit" disabled={loading} className="rc-btn primary auth-submit-btn">
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'signup'
                  ? `Create ${(role === 'recruiter' || role === 'admin') ? 'Recruiter' : 'Job Seeker'} Account`
                  : 'Send Reset Link'}
          </button>
        </form>

        <div className="auth-footer-switch">
          {mode === 'login' && (
            <>
              New to 7CodeArena?{' '}
              <button type="button" onClick={() => handleModeSwitch('signup')} className="auth-link-btn">
                Create an account
              </button>
            </>
          )}
          {(mode === 'signup' || mode === 'forgot') && (
            <>
              Already have an account?{' '}
              <button type="button" onClick={() => handleModeSwitch('login')} className="auth-link-btn">
                Sign in instead
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
