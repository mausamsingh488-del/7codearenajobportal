import { useState, useEffect } from 'react'
import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import AuthModal from './AuthModal.jsx'
import { api } from '../utils/api.js'
import { isDevPreviewAuthActive } from '../config/featureFlags.js'
import RecruiterShell from './recruiter/RecruiterShell.jsx'
import SeekerShell from './seeker/SeekerShell.jsx'

export default function Layout({ ctx = {} }) {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    currentUser,
    userProfile,
    role,
    status,
    recruiterStatus,
    isSuperAdmin,
    isAdmin,
    isRecruiter: hasRecruiterRole,
    logout,
    resendVerificationEmail
  } = useAuth()

  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authModalMode, setAuthModalMode] = useState('login')
  const [authModalDefaultRole, setAuthModalDefaultRole] = useState('user')
  const [resendStatus, setResendStatus] = useState('')
  const [maintenanceBanner, setMaintenanceBanner] = useState('')

  useEffect(() => {
    api.getPlatformStatus()
      .then((res) => {
        if (res?.maintenanceBanner) setMaintenanceBanner(res.maintenanceBanner)
      })
      .catch(() => {})
  }, [])

  const devPreviewMode = isDevPreviewAuthActive()
  const inRecruiterArea = location.pathname.startsWith('/recruiter')
  const canAccessRecruiter = Boolean((currentUser && hasRecruiterRole) || devPreviewMode)
  const isJobSeekerBlocked = Boolean(!devPreviewMode && currentUser && !hasRecruiterRole)

  const openAuth = (mode = 'login', defaultRole = 'user') => {
    setAuthModalMode(mode)
    setAuthModalDefaultRole(defaultRole)
    setAuthModalOpen(true)
  }

  useEffect(() => {
    const onOpenAuthEvent = (e) => {
      const detail = e?.detail || {}
      openAuth(detail.mode || 'login', detail.defaultRole || 'user')
    }
    window.addEventListener('7ca-open-auth', onOpenAuthEvent)
    return () => window.removeEventListener('7ca-open-auth', onOpenAuthEvent)
  }, [])

  const handleResendVerification = async () => {
    try {
      await resendVerificationEmail()
      setResendStatus('Verification link dispatched! Check your email.')
      setTimeout(() => setResendStatus(''), 4000)
    } catch {
      setResendStatus('Could not resend email right now.')
      setTimeout(() => setResendStatus(''), 4000)
    }
  }

  const pickDisplayName = (...vals) =>
    vals.map((v) => String(v || '').trim()).find((v) => v && v.toLowerCase() !== 'user') || ''

  const displayName = currentUser
    ? (pickDisplayName(userProfile?.name, currentUser.displayName, currentUser.email?.split('@')[0]) || 'Member')
    : null
  const initials = displayName
    ? displayName.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()
    : 'AM'

  const portalSwitchPill = !isJobSeekerBlocked ? (
    <div className="role-switch-pill" role="tablist" aria-label="Portal Mode Switcher">
      <button
        type="button"
        role="tab"
        aria-selected={!inRecruiterArea}
        className={`role-tab-btn ${!inRecruiterArea ? 'active-tab' : ''}`}
        onClick={() => navigate('/')}
      >
        <svg className="role-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span><span className="role-tab-prefix">For </span>Job Seekers</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={inRecruiterArea}
        className={`role-tab-btn ${inRecruiterArea ? 'active-tab' : ''}`}
        onClick={() => {
          if (canAccessRecruiter) {
            navigate('/recruiter')
          } else {
            openAuth('signup', 'recruiter')
          }
        }}
      >
        <svg className="role-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect width="20" height="14" x="2" y="7" rx="2" ry="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </svg>
        <span>{canAccessRecruiter ? <><span className="role-tab-prefix">For </span>Recruiters</> : 'Recruiter Portal'}</span>
      </button>
    </div>
  ) : null

  const authControls = currentUser ? (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, position: 'relative' }}>
      {devPreviewMode && (
        <button type="button" onClick={() => openAuth('login')} className="rc-btn sm" title="Open Login / Switch Account Modal">
          Login
        </button>
      )}
      <button
        type="button"
        onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
        className="user-profile-badge"
        style={{ background: 'transparent', border: 0, cursor: 'pointer', padding: 0 }}
        aria-expanded={profileDropdownOpen}
      >
        <div className="user-avatar-circle">
          {userProfile?.photoURL ? (
            <img src={userProfile.photoURL} alt={displayName} style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} />
          ) : (
            initials
          )}
        </div>
        <div className="user-meta hide-s" style={{ textAlign: 'left' }}>
          <span className="user-name">
            {displayName}{' '}
            {isSuperAdmin && <span className="rc-badge primary" style={{ fontSize: 9.5, padding: '0 5px' }}>SUPER</span>}
            {hasRecruiterRole && !isSuperAdmin && (status === 'pending' || recruiterStatus === 'pending') && (
              <span className="rc-badge warn" style={{ fontSize: 9.5, padding: '0 5px' }}>Pending</span>
            )}
          </span>
          <span className="user-role">
            {isSuperAdmin
              ? 'Super Administrator'
              : (userProfile?.companyName || (hasRecruiterRole ? 'Recruiter' : 'Job Seeker'))}
          </span>
        </div>
      </button>

      {profileDropdownOpen && (
        <div className="rc-popover" style={{ width: 'min(230px, calc(100vw - 24px))', padding: 8 }}>
          <div style={{ padding: '8px 10px', borderBottom: '1px solid #EAEEF2', marginBottom: 6 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#101828' }}>{displayName}</div>
            <div style={{ fontSize: 11, color: '#667085', overflow: 'hidden', textOverflow: 'ellipsis' }}>{currentUser.email}</div>
          </div>
          <Link to="/profile" onClick={() => setProfileDropdownOpen(false)} className="rc-notif-item" style={{ textDecoration: 'none', color: '#344054', fontSize: 12.5 }}>
            My Profile
          </Link>
          {isSuperAdmin && (
            <Link to="/recruiter/superadmin" onClick={() => setProfileDropdownOpen(false)} className="rc-notif-item" style={{ textDecoration: 'none', color: '#3A0F34', fontWeight: 700, fontSize: 12.5 }}>
              Superadmin Panel
            </Link>
          )}
          <Link to={inRecruiterArea ? '/recruiter/settings' : '/settings'} onClick={() => setProfileDropdownOpen(false)} className="rc-notif-item" style={{ textDecoration: 'none', color: '#344054', fontSize: 12.5 }}>
            Account Settings
          </Link>
          <div style={{ borderTop: '1px solid #EAEEF2', margin: '4px 0' }} />
          <button
            type="button"
            onClick={() => { setProfileDropdownOpen(false); logout() }}
            className="rc-notif-item"
            style={{ color: '#B42318', fontWeight: 600, fontSize: 12.5 }}
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  ) : (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div className="user-profile-badge" style={{ opacity: 0.9 }}>
        <div className="user-avatar-circle" style={{ background: '#EAEEF2', color: '#475467' }}>?</div>
        <div className="user-meta hide-s" style={{ textAlign: 'left' }}>
          <span className="user-name">Guest Mode</span>
          <span className="user-role">Sign in for full access</span>
        </div>
      </div>
      <button type="button" onClick={() => openAuth('login')} className="rc-btn primary sm" title="Sign In or Create Account">
        Sign In
      </button>
    </div>
  )

  const statusBanners = (
    <>
      {maintenanceBanner && (
        <div role="status" style={{ background: '#F0F9FF', borderBottom: '1px solid #B9E6FE', padding: '8px 20px', fontSize: 12.5, color: '#026AA2', fontWeight: 500 }}>
          {maintenanceBanner}
        </div>
      )}
      {currentUser && (status === 'suspended' || userProfile?.status === 'suspended') && (
        <div role="alert" style={{ background: '#FEF3F2', borderBottom: '1px solid #FECDCA', padding: '8px 20px', fontSize: 12.5, color: '#B42318', fontWeight: 600 }}>
          Account Suspended: Your account is currently suspended. Contact support in Help Center for review; submissions and profile changes are restricted.
        </div>
      )}
      {currentUser && !currentUser.emailVerified && (
        <div style={{ background: '#FFFAEB', borderBottom: '1px solid #FEDF89', padding: '8px 20px', fontSize: 12, color: '#B54708', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span>Your email is not verified yet. Please check your inbox at <strong>{currentUser.email}</strong>.</span>
          <button type="button" onClick={handleResendVerification} className="rc-btn sm">
            {resendStatus || 'Resend verification link'}
          </button>
        </div>
      )}
      {currentUser && hasRecruiterRole && !isSuperAdmin && (status === 'pending' || recruiterStatus === 'pending') && inRecruiterArea && (
        <div style={{ background: '#FFFAEB', borderBottom: '1px solid #FEDF89', padding: '8px 20px', fontSize: 12, color: '#B54708' }}>
          Your recruiter account (<strong>{userProfile?.companyName || displayName}</strong>) is pending verification. Complete verification in Company Profile or wait for admin approval to publish jobs.
        </div>
      )}
    </>
  )

  const recruiterAccessGuard = inRecruiterArea && !canAccessRecruiter ? (
    <div style={{ maxWidth: 560, margin: '48px auto', background: '#fff', border: '1px solid #E4E7EC', borderRadius: 16, padding: 28, textAlign: 'center' }}>
      <div className="rc-badge err" style={{ marginBottom: 12 }}>
        {isJobSeekerBlocked ? '403 · Access Restricted' : 'Authentication Required'}
      </div>
      <h2 style={{ margin: '0 0 8px', fontSize: 20, color: '#101828' }}>
        {isJobSeekerBlocked ? 'Recruiter Suite Requires an Employer Account' : 'Sign In to Access Recruiter Command'}
      </h2>
      <p style={{ margin: '0 0 18px', fontSize: 13.5, color: '#475467', lineHeight: 1.55 }}>
        {isJobSeekerBlocked
          ? 'You are currently signed in as a Job Seeker. Job Seeker accounts cannot access recruiter or admin tools.'
          : 'Sign in with a verified Recruiter or Admin account, or register a new company workspace.'}
      </p>
      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <button type="button" className="rc-btn primary" onClick={() => navigate('/')}>
          Go to Job Seeker Dashboard
        </button>
        {!currentUser && (
          <>
            <button type="button" className="rc-btn" onClick={() => openAuth('login', 'recruiter')}>
              Recruiter Sign In
            </button>
            <button type="button" className="rc-btn" onClick={() => openAuth('signup', 'recruiter')}>
              Register Company
            </button>
          </>
        )}
      </div>
    </div>
  ) : null

  return (
    <>
      {inRecruiterArea ? (
        canAccessRecruiter ? (
          <RecruiterShell
            basePath="/recruiter"
            candidates={ctx.candidates || []}
            jobs={ctx.jobs || []}
            centerSlot={portalSwitchPill}
            authSlot={authControls}
            isSuperAdmin={isSuperAdmin}
            isAdmin={isAdmin}
            companyStatusBanner={statusBanners}
          >
            <Outlet context={ctx} />
          </RecruiterShell>
        ) : (
          <SeekerShell
            jobs={ctx.jobs || []}
            apps={ctx.apps || []}
            apply={ctx.apply}
            profile={ctx.profile}
            canAccessRecruiter={false}
            centerSlot={portalSwitchPill}
            authSlot={authControls}
            statusBanners={statusBanners}
          >
            {recruiterAccessGuard}
          </SeekerShell>
        )
      ) : (
        <SeekerShell
          jobs={ctx.jobs || []}
          apps={ctx.apps || []}
          apply={ctx.apply}
          profile={ctx.profile}
          canAccessRecruiter={canAccessRecruiter}
          centerSlot={portalSwitchPill}
          authSlot={authControls}
          statusBanners={statusBanners}
        >
          <Outlet context={ctx} />
        </SeekerShell>
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authModalMode}
        defaultRole={authModalDefaultRole}
      />
    </>
  )
}
