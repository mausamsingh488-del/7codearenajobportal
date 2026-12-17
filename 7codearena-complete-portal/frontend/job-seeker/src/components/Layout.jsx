import { useState } from 'react'
import { Outlet, useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import AuthModal from './AuthModal.jsx'
import RecruiterShell from './recruiter/RecruiterShell.jsx'
import SeekerShell from './seeker/SeekerShell.jsx'

export default function Layout({ ctx }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { currentUser, userProfile, role, status, isSuperAdmin, logout, resendVerificationEmail } = useAuth()

  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [authModalMode, setAuthModalMode] = useState('login')
  const [authModalDefaultRole, setAuthModalDefaultRole] = useState('user')
  const [resendStatus, setResendStatus] = useState('')

  const isRecruiter = location.pathname.startsWith('/recruiter')

  const openAuth = (mode = 'login', defaultRole = 'user') => {
    setAuthModalMode(mode)
    setAuthModalDefaultRole(defaultRole)
    setAuthModalOpen(true)
  }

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

  const displayName = currentUser
    ? (userProfile?.name || currentUser.displayName || currentUser.email?.split('@')[0] || 'User')
    : null
  const initials = displayName
    ? displayName.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()
    : 'AM'

  const portalSwitchPill = (
    <div className="role-switch-pill" role="tablist" aria-label="Portal Mode Switcher">
      <button
        type="button"
        role="tab"
        aria-selected={!isRecruiter}
        className={`role-tab-btn ${!isRecruiter ? 'active-tab' : ''}`}
        onClick={() => navigate('/')}
      >
        <svg className="role-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
        <span>For Job Seekers</span>
      </button>

      <button
        type="button"
        role="tab"
        aria-selected={isRecruiter}
        className={`role-tab-btn ${isRecruiter ? 'active-tab' : ''}`}
        onClick={() => navigate('/recruiter')}
      >
        <svg className="role-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect width="20" height="14" x="2" y="7" rx="2" ry="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </svg>
        <span>For Recruiters</span>
      </button>
    </div>
  )

  const authControls = currentUser ? (
    <div style={{ position: 'relative' }}>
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
            {role === 'admin' && status === 'pending' && <span className="rc-badge warn" style={{ fontSize: 9.5, padding: '0 5px' }}>Pending</span>}
          </span>
          <span className="user-role">
            {isSuperAdmin ? 'Super Administrator' : (userProfile?.companyName || (role === 'admin' ? 'Recruiter' : 'Job Seeker'))}
          </span>
        </div>
      </button>

      {profileDropdownOpen && (
        <div className="rc-popover" style={{ width: 230, padding: 8 }}>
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
          <Link to={isRecruiter ? '/recruiter/settings' : '/settings'} onClick={() => setProfileDropdownOpen(false)} className="rc-notif-item" style={{ textDecoration: 'none', color: '#344054', fontSize: 12.5 }}>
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
      <Link to="/profile" className="user-profile-badge" style={{ textDecoration: 'none' }}>
        <div className="user-avatar-circle">AM</div>
        <div className="user-meta hide-s" style={{ textAlign: 'left' }}>
          <span className="user-name">Welcome back, Candidate</span>
          <span className="user-role">Software Engineer</span>
        </div>
      </Link>
      <button type="button" onClick={() => openAuth('login')} className="rc-btn sm hide-s" title="Connect Firebase Account">
        Account
      </button>
    </div>
  )

  const statusBanners = (
    <>
      {currentUser && !currentUser.emailVerified && (
        <div style={{ background: '#FFFAEB', borderBottom: '1px solid #FEDF89', padding: '8px 20px', fontSize: 12, color: '#B54708', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <span>Your email is not verified yet. Please check your inbox at <strong>{currentUser.email}</strong>.</span>
          <button type="button" onClick={handleResendVerification} className="rc-btn sm">
            {resendStatus || 'Resend verification link'}
          </button>
        </div>
      )}
      {currentUser && role === 'admin' && status === 'pending' && isRecruiter && (
        <div style={{ background: '#FFFAEB', borderBottom: '1px solid #FEDF89', padding: '8px 20px', fontSize: 12, color: '#B54708' }}>
          Your company account (<strong>{userProfile?.companyName}</strong>) is pending Superadmin approval. Job posting unlocks once approved.
        </div>
      )}
    </>
  )

  return (
    <>
      {isRecruiter ? (
        <RecruiterShell
          basePath="/recruiter"
          candidates={ctx.candidates || []}
          jobs={ctx.jobs || []}
          centerSlot={portalSwitchPill}
          authSlot={authControls}
          isSuperAdmin={isSuperAdmin}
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
