import { useState } from 'react'
import { NavLink, Outlet, useNavigate, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import AuthModal from './AuthModal.jsx'
import RecruiterShell from './recruiter/RecruiterShell.jsx'

export default function Layout({ ctx }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { currentUser, userProfile, role, status, isSuperAdmin, logout, resendVerificationEmail } = useAuth()

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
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

  // Seeker Navigation Items
  const seekerNav = [
    {
      to: '/',
      label: 'Explore',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      )
    },
    {
      to: '/dashboard',
      label: 'Dashboard',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect width="20" height="14" x="2" y="7" rx="2" ry="2" />
          <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </svg>
      )
    },
    {
      to: '/profile',
      label: 'Job Profile',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      )
    },
    {
      to: '/interviews',
      label: 'Interviews',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M3 10h18" />
        </svg>
      )
    },
    {
      to: '/assessments',
      label: 'Assessments',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" x2="8" y1="13" y2="13" />
          <line x1="16" x2="8" y1="17" y2="17" />
          <line x1="10" x2="8" y1="9" y2="9" />
        </svg>
      )
    },
    {
      to: '/referrals',
      label: 'Referrals',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
          <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
          <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
          <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
        </svg>
      )
    },
    {
      to: '/recruiter',
      label: 'Recruiter Dashboard',
      hasNewBadge: true,
      icon: (
        <div style={{ position: 'relative', display: 'inline-block' }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect width="20" height="14" x="2" y="7" rx="2" ry="2" />
            <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
          </svg>
          <span className="badge-new-dot">New</span>
        </div>
      )
    }
  ]

  // Recruiter Navigation Items
  const recruiterNav = [
    {
      to: '/recruiter',
      label: 'Dashboard',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect width="7" height="9" x="3" y="3" rx="1" />
          <rect width="7" height="5" x="14" y="3" rx="1" />
          <rect width="7" height="9" x="14" y="12" rx="1" />
          <rect width="7" height="5" x="3" y="16" rx="1" />
        </svg>
      )
    },
    {
      to: '/recruiter/post-job',
      label: 'Post a Job',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v8" />
          <path d="M8 12h8" />
        </svg>
      )
    },
    {
      to: '/recruiter/jobs',
      label: 'Manage Jobs',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" x2="8" y1="13" y2="13" />
          <line x1="16" x2="8" y1="17" y2="17" />
        </svg>
      )
    },
    {
      to: '/recruiter/applicants',
      label: 'Applicants',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      )
    },
    {
      to: '/recruiter/shortlisted',
      label: 'Pipeline',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </svg>
      )
    },
    {
      to: '/recruiter/interviews',
      label: 'Interviews',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect width="18" height="18" x="3" y="4" rx="2" />
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <path d="M3 10h18" />
        </svg>
      )
    },
    {
      to: '/recruiter/assessments',
      label: 'Assessments',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="m9 11 3 3L22 4" />
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
        </svg>
      )
    },
    {
      to: '/recruiter/messages',
      label: 'Messages',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      )
    },
    {
      to: '/recruiter/company',
      label: 'Company',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18" />
          <path d="M19 21v-4" />
          <path d="M19 17a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v4" />
          <path d="M9 10h.01" />
          <path d="M15 10h.01" />
          <path d="M9 14h.01" />
          <path d="M15 14h.01" />
          <rect width="12" height="18" x="6" y="3" rx="1" />
        </svg>
      )
    }
  ]

  // Add Super Admin menu item if user is superadmin
  if (isSuperAdmin) {
    recruiterNav.push({
      to: '/recruiter/superadmin',
      label: 'Super Admin',
      hasNewBadge: true,
      icon: (
        <div style={{ position: 'relative', display: 'inline-block' }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          <span className="badge-new-dot" style={{ background: '#a855f7' }}>Master</span>
        </div>
      )
    })
  }

  const currentNav = isRecruiter ? recruiterNav : seekerNav

  // Compute initials or display name
  const displayName = currentUser ? (userProfile?.name || currentUser.displayName || currentUser.email?.split('@')[0] || 'User') : null
  const initials = displayName ? displayName.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase() : 'AM'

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
      <button type="button" onClick={() => openAuth('login')} className="rc-btn sm">Sign In</button>
      <button type="button" onClick={() => openAuth('signup')} className="rc-btn sm primary hide-s">Sign Up</button>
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

  if (isRecruiter) {
    return (
      <>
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
        <AuthModal
          isOpen={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
          initialMode={authModalMode}
          defaultRole={authModalDefaultRole}
        />
      </>
    )
  }

  return (
    <div className="layout-shell">
      {/* LEFT SIDEBAR */}
      <aside className={`custom-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-logo-container">
          <Link to="/" className="sidebar-logo-link" title="7CodeArena Home">
            <svg className="swirl-logo-svg" viewBox="0 0 100 100" fill="none">
              <defs>
                <linearGradient id="swirlOrange" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#f59e0b" />
                  <stop offset="50%" stopColor="#ea580c" />
                  <stop offset="100%" stopColor="#dc2626" />
                </linearGradient>
                <linearGradient id="swirlBlue" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#2563eb" />
                </linearGradient>
              </defs>
              <path
                d="M 24 52 C 24 26, 52 16, 76 26 C 92 34, 94 56, 82 72 C 70 88, 42 92, 26 78 C 18 70, 18 60, 26 52 C 32 46, 44 48, 50 56"
                stroke="url(#swirlOrange)"
                strokeWidth="11"
                strokeLinecap="round"
              />
              <path
                d="M 76 46 C 76 28, 54 22, 40 32 C 28 40, 26 56, 38 70 C 48 82, 70 80, 78 66"
                stroke="url(#swirlBlue)"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <circle cx="50" cy="50" r="8" fill="#0f172a" />
              <circle cx="50" cy="50" r="3.5" fill="#38bdf8" />
            </svg>
          </Link>
        </div>

        <nav className="sidebar-rail-nav" aria-label="Main Navigation">
          {currentNav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/' || item.to === '/recruiter'}
              className={({ isActive }) => `rail-nav-item ${isActive ? 'active-pill' : ''}`}
              onClick={() => setMobileMenuOpen(false)}
            >
              <div className="rail-icon-wrapper">
                {item.icon}
              </div>
              <span className="rail-item-label">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="layout-main">
        {/* TOP HEADER */}
        <header className="custom-top-header">
          <button
            className="mobile-toggle-btn"
            aria-label="Toggle Navigation"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            ☰
          </button>

          <div className="header-left-title">
            <h2 className="header-role-title">
              {isRecruiter ? 'Recruiter Command Center' : 'Explore Opportunities'}
            </h2>
          </div>

          <div className="header-pill-toggle-container">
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
          </div>

          {/* RIGHT: Notifications & User Avatar or Login Buttons */}
          <div className="header-right-actions">
            <Link to={isRecruiter ? '/recruiter/messages' : '/messages'} className="notif-badge-btn" title="Messages">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span className="notif-dot-count">{ctx.unread || 3}</span>
            </Link>

            {currentUser ? (
              <div className="relative">
                <button
                  onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                  className="user-profile-badge flex items-center gap-2 cursor-pointer focus:outline-none"
                  aria-expanded={profileDropdownOpen}
                >
                  <div className={`user-avatar-circle ${isSuperAdmin ? 'ring-2 ring-purple-500 shadow-lg shadow-purple-500/20' : ''}`}>
                    {userProfile?.photoURL ? (
                      <img src={userProfile.photoURL} alt={displayName} className="w-full h-full rounded-full object-cover" />
                    ) : (
                      initials
                    )}
                  </div>
                  <div className="user-meta hide-s text-left">
                    <span className="user-name flex items-center gap-1.5">
                      <span>{displayName}</span>
                      {isSuperAdmin && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] bg-purple-500/20 text-purple-300 font-bold border border-purple-500/40">
                          SUPER
                        </span>
                      )}
                      {role === 'admin' && status === 'pending' && (
                        <span className="px-1.5 py-0.2 rounded text-[10px] bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/40">
                          Pending
                        </span>
                      )}
                    </span>
                    <span className="user-role">
                      {isSuperAdmin ? 'Super Administrator' : (userProfile?.companyName || (role === 'admin' ? 'Recruiter' : 'Job Seeker'))}
                    </span>
                  </div>
                </button>

                {/* Profile Dropdown Menu */}
                {profileDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-zinc-950 border border-zinc-800 p-2 shadow-2xl z-50 text-left animate-fadeIn">
                    <div className="p-2 border-b border-zinc-800/80 mb-1">
                      <p className="text-xs font-semibold text-white truncate">{displayName}</p>
                      <p className="text-[11px] text-zinc-400 truncate">{currentUser.email}</p>
                    </div>

                    <Link
                      to="/profile"
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-900 rounded-xl transition"
                    >
                      <span>👤</span> My Profile
                    </Link>

                    {isSuperAdmin && (
                      <Link
                        to="/recruiter/superadmin"
                        onClick={() => setProfileDropdownOpen(false)}
                        className="flex items-center gap-2 px-3 py-2 text-xs text-purple-300 hover:text-purple-200 hover:bg-purple-950/40 rounded-xl transition font-semibold"
                      >
                        <span>⚡</span> Superadmin Panel
                      </Link>
                    )}

                    <Link
                      to={isRecruiter ? '/recruiter/settings' : '/settings'}
                      onClick={() => setProfileDropdownOpen(false)}
                      className="flex items-center gap-2 px-3 py-2 text-xs text-zinc-300 hover:text-white hover:bg-zinc-900 rounded-xl transition"
                    >
                      <span>⚙️</span> Account Settings
                    </Link>

                    <div className="border-t border-zinc-800/80 my-1" />

                    <button
                      onClick={() => {
                        setProfileDropdownOpen(false)
                        logout()
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-950/30 rounded-xl transition"
                    >
                      <span>🚪</span> Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openAuth('login')}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-zinc-200 hover:text-white bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-700/80 transition"
                >
                  Sign In
                </button>
                <button
                  onClick={() => openAuth('signup')}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-violet-600 hover:bg-violet-500 shadow-md shadow-violet-600/30 transition hide-s"
                >
                  Sign Up
                </button>
              </div>
            )}
          </div>
        </header>

        {/* EMAIL VERIFICATION WARNING BANNER */}
        {currentUser && !currentUser.emailVerified && (
          <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-2.5 text-xs text-amber-300 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span>⚠️</span>
              <span>
                Your email is not verified yet. Please check your inbox at <strong>{currentUser.email}</strong>.
              </span>
            </div>
            <button
              onClick={handleResendVerification}
              className="text-xs font-bold underline hover:text-amber-200 transition"
            >
              {resendStatus || 'Resend verification link'}
            </button>
          </div>
        )}

        {/* COMPANY ACCOUNT PENDING BANNER */}
        {currentUser && role === 'admin' && status === 'pending' && isRecruiter && (
          <div className="bg-amber-950/40 border-b border-amber-500/30 px-4 py-2.5 text-xs text-amber-300 flex items-center gap-2">
            <span>⏳</span>
            <span>
              Your company account (<strong>{userProfile?.companyName}</strong>) is currently pending Superadmin review. Job posting will be unlocked once approved.
            </span>
          </div>
        )}

        {/* PAGE CONTENT */}
        <main className="custom-content-wrapper">
          <Outlet context={ctx} />
        </main>
      </div>

      {/* Global Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authModalMode}
        defaultRole={authModalDefaultRole}
      />
    </div>
  )
}
