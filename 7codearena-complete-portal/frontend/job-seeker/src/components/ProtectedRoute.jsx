import React from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProtectedRoute({
  children,
  allowedRoles = [],
  requireVerifiedEmail = false,
  requireApproved = false,
  onOpenAuth = () => {}
}) {
  const { currentUser, userProfile, role, status, loading, resendVerificationEmail } = useAuth()
  const location = useLocation()
  const [resendStatus, setResendStatus] = React.useState('')

  if (loading) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center p-8">
        <div className="w-12 h-12 rounded-full border-4 border-violet-500/20 border-t-violet-500 animate-spin mb-4" />
        <p className="text-zinc-400 text-sm">Authenticating session...</p>
      </div>
    )
  }

  // Not signed in
  if (!currentUser) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-violet-600/10 border border-violet-500/30 flex items-center justify-center mb-4 text-violet-400 text-2xl">
          🔒
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Authentication Required</h2>
        <p className="text-zinc-400 text-sm max-w-md mb-6">
          You must be logged in to access this area of 7CodeArena.
        </p>
        <button
          onClick={() => onOpenAuth('login')}
          className="px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-medium text-sm transition shadow-lg shadow-violet-600/30"
        >
          Sign In to Continue
        </button>
      </div>
    )
  }

  // Account suspended
  if (status === 'suspended') {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mb-4 text-rose-400 text-2xl">
          ⛔
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Account Suspended</h2>
        <p className="text-zinc-400 text-sm max-w-md mb-4">
          Your account has been suspended by an administrator. If you believe this is a mistake, please reach out to support@7codearena.com.
        </p>
      </div>
    )
  }

  // Email verification required
  if (requireVerifiedEmail && !currentUser.emailVerified) {
    const handleResend = async () => {
      try {
        await resendVerificationEmail()
        setResendStatus('Verification email sent! Check your inbox.')
      } catch (err) {
        setResendStatus('Failed to send verification email. Try again later.')
      }
    }

    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mb-4 text-amber-400 text-2xl">
          ✉️
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Email Verification Needed</h2>
        <p className="text-zinc-400 text-sm max-w-md mb-4">
          We sent a verification link to <span className="text-white font-medium">{currentUser.email}</span>. Please verify your email to unlock all features.
        </p>
        <button
          onClick={handleResend}
          className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white font-medium text-sm transition"
        >
          Resend Verification Email
        </button>
        {resendStatus && <p className="mt-3 text-xs text-amber-400">{resendStatus}</p>}
      </div>
    )
  }

  // Role permissions check (superadmin always passes)
  if (allowedRoles.length > 0 && role !== 'superadmin' && !allowedRoles.includes(role)) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center mb-4 text-rose-400 text-2xl">
          🚫
        </div>
        <h2 className="text-xl font-bold text-white mb-2">Access Restricted</h2>
        <p className="text-zinc-400 text-sm max-w-md mb-6">
          This section is reserved for <span className="text-violet-400 font-semibold">{allowedRoles.join(' or ')}</span> accounts. Your current role is <span className="text-zinc-200 font-semibold">{role}</span>.
        </p>
        <a
          href="/"
          className="px-5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-sm transition"
        >
          Return to Arena Home
        </a>
      </div>
    )
  }

  // Company pending approval check
  if (requireApproved && role === 'admin' && status === 'pending') {
    return (
      <div className="max-w-4xl mx-auto p-6 mt-8">
        <div className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/30 rounded-2xl p-6 text-left">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center text-amber-400 text-xl shrink-0">
              ⏳
            </div>
            <div>
              <h3 className="text-lg font-bold text-white mb-1">Company Account Under Review</h3>
              <p className="text-sm text-zinc-300 leading-relaxed mb-4">
                Welcome, <strong className="text-white">{userProfile?.companyName || userProfile?.name}</strong>! Your recruiter application is currently being reviewed by our Superadmin team to ensure safety and quality in 7CodeArena.
              </p>
              <div className="flex flex-wrap gap-3 text-xs text-amber-400/90 bg-amber-950/30 p-3 rounded-xl border border-amber-500/20 mb-4">
                <span>• Posting and editing jobs will be enabled once approved</span>
                <span>• Average approval time: under 24 hours</span>
              </div>
              <p className="text-xs text-zinc-400">
                Logged in as: <strong className="text-zinc-200">{currentUser.email}</strong> (Role: Admin / Status: Pending)
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return children
}
