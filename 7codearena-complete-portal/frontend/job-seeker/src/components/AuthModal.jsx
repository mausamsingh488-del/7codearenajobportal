import React, { useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'

export default function AuthModal({ isOpen, onClose, initialMode = 'login', defaultRole = 'user' }) {
  const { login, signup, loginWithGoogle, resetPassword, authError } = useAuth()

  const [mode, setMode] = useState(initialMode) // 'login' | 'signup' | 'forgot'
  const [role, setRole] = useState(defaultRole) // 'user' | 'admin'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [companyName, setCompanyName] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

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
        if (!name.trim()) throw new Error('Please enter your full name')
        if (role === 'admin' && !companyName.trim()) throw new Error('Please enter your company or organization name')
        if (password.length < 6) throw new Error('Password must be at least 6 characters')

        await signup({
          email,
          password,
          name,
          role,
          companyName: role === 'admin' ? companyName : undefined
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
      await loginWithGoogle(role, role === 'admin' ? companyName : undefined)
      handleClose()
    } catch (err) {
      setErrorMessage(err.message || 'Google sign-in was cancelled or failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-3xl p-6 md:p-8 shadow-2xl shadow-violet-500/10 text-left overflow-hidden">
        {/* Glow ambient background */}
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-violet-600/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-fuchsia-600/15 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white flex items-center justify-center transition"
          aria-label="Close modal"
        >
          ✕
        </button>

        {/* Modal Header */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2.5 h-2.5 rounded-full bg-violet-500 animate-pulse" />
            <span className="text-xs uppercase tracking-widest font-bold text-violet-400">7Code Arena Auth</span>
          </div>
          <h2 className="text-2xl font-bold text-white tracking-tight">
            {mode === 'login' && 'Welcome Back'}
            {mode === 'signup' && 'Create Arena Account'}
            {mode === 'forgot' && 'Reset Your Password'}
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            {mode === 'login' && 'Access coding challenges, jobs, and applications.'}
            {mode === 'signup' && 'Choose your arena journey and level up your career.'}
            {mode === 'forgot' && 'Enter your email to receive a secure recovery link.'}
          </p>
        </div>

        {/* Role Picker (Only shown in Signup mode) */}
        {mode === 'signup' && (
          <div className="grid grid-cols-2 gap-2 mb-5 p-1 bg-zinc-900/90 rounded-2xl border border-zinc-800">
            <button
              type="button"
              onClick={() => setRole('user')}
              className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                role === 'user'
                  ? 'bg-violet-600 text-white shadow-md shadow-violet-600/30'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span>🎯</span> Job Seeker
            </button>
            <button
              type="button"
              onClick={() => setRole('admin')}
              className={`py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition ${
                role === 'admin'
                  ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <span>🏢</span> Hiring / Company
            </button>
          </div>
        )}

        {/* Google Sign-In Button */}
        {mode !== 'forgot' && (
          <div className="mb-4">
            <button
              type="button"
              onClick={handleGoogleAuth}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-850 border border-zinc-800 hover:border-zinc-700 text-sm font-medium text-zinc-200 transition"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="relative my-4 text-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-zinc-800" />
              </div>
              <span className="relative px-3 bg-zinc-950 text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                Or with email
              </span>
            </div>
          </div>
        )}

        {/* Error Alert */}
        {(errorMessage || authError) && (
          <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs flex items-center gap-2">
            <span>⚠️</span>
            <span>{errorMessage || authError}</span>
          </div>
        )}

        {/* Success Alert */}
        {successMessage && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs flex items-center gap-2">
            <span>✔</span>
            <span>{successMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Mausam Rajput"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-violet-500 focus:outline-none text-white text-sm transition"
              />
            </div>
          )}

          {mode === 'signup' && role === 'admin' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-300 mb-1">Company / Organization</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="e.g. Google, Flipkart, 7Code Labs"
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-amber-500 focus:outline-none text-white text-sm transition"
              />
              <p className="mt-1 text-[11px] text-amber-400/80">
                Company accounts require Superadmin approval before posting jobs.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-zinc-300 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-violet-500 focus:outline-none text-white text-sm transition"
            />
          </div>

          {mode !== 'forgot' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-zinc-300">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => handleModeSwitch('forgot')}
                    className="text-xs text-violet-400 hover:text-violet-300 transition"
                  >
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
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-violet-500 focus:outline-none text-white text-sm transition"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className={`w-full py-2.5 px-4 rounded-xl text-white font-semibold text-sm transition shadow-lg flex items-center justify-center gap-2 ${
              role === 'admin' && mode === 'signup'
                ? 'bg-amber-600 hover:bg-amber-500 shadow-amber-600/30'
                : 'bg-violet-600 hover:bg-violet-500 shadow-violet-600/30'
            } ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
          >
            {loading ? (
              <span className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
            ) : null}
            <span>
              {mode === 'login' && 'Sign In'}
              {mode === 'signup' && (role === 'admin' ? 'Register Company' : 'Start Coding')}
              {mode === 'forgot' && 'Send Recovery Email'}
            </span>
          </button>
        </form>

        {/* Footer mode switches */}
        <div className="mt-5 text-center text-xs text-zinc-400">
          {mode === 'login' && (
            <p>
              Don't have an arena account?{' '}
              <button
                type="button"
                onClick={() => handleModeSwitch('signup')}
                className="text-violet-400 hover:text-violet-300 font-semibold transition"
              >
                Sign up free
              </button>
            </p>
          )}

          {mode === 'signup' && (
            <p>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => handleModeSwitch('login')}
                className="text-violet-400 hover:text-violet-300 font-semibold transition"
              >
                Sign in
              </button>
            </p>
          )}

          {mode === 'forgot' && (
            <p>
              Remembered your password?{' '}
              <button
                type="button"
                onClick={() => handleModeSwitch('login')}
                className="text-violet-400 hover:text-violet-300 font-semibold transition"
              >
                Back to sign in
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
