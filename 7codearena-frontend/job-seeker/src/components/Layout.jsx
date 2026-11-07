import { useState } from 'react'
import { NavLink, Outlet, useNavigate, useLocation, Link } from 'react-router-dom'

export default function Layout({ ctx }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const isRecruiter = location.pathname.startsWith('/recruiter')

  // Seeker Navigation Items (Exact match to Image 2)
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

  const currentNav = isRecruiter ? recruiterNav : seekerNav

  return (
    <div className="layout-shell">
      {/* LEFT SIDEBAR (Styled exactly according to Image 2) */}
      <aside className={`custom-sidebar ${mobileMenuOpen ? 'mobile-open' : ''}`}>
        {/* Colorful Swirl Logo at Top */}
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
              {/* Outer swirl arc (warm orange/amber) */}
              <path
                d="M 24 52 C 24 26, 52 16, 76 26 C 92 34, 94 56, 82 72 C 70 88, 42 92, 26 78 C 18 70, 18 60, 26 52 C 32 46, 44 48, 50 56"
                stroke="url(#swirlOrange)"
                strokeWidth="11"
                strokeLinecap="round"
              />
              {/* Inner swirl arc (cool cyan/blue) */}
              <path
                d="M 76 46 C 76 28, 54 22, 40 32 C 28 40, 26 56, 38 70 C 48 82, 70 80, 78 66"
                stroke="url(#swirlBlue)"
                strokeWidth="9"
                strokeLinecap="round"
              />
              {/* Center nucleus */}
              <circle cx="50" cy="50" r="8" fill="#0f172a" />
              <circle cx="50" cy="50" r="3.5" fill="#38bdf8" />
            </svg>
          </Link>
        </div>

        {/* Vertical Rail Navigation Items */}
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
        {/* TOP HEADER (Exact Image 1 Toggle Pill + Search + Profile) */}
        <header className="custom-top-header">
          {/* Mobile hamburger menu button */}
          <button
            className="mobile-toggle-btn"
            aria-label="Toggle Navigation"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            ☰
          </button>

          {/* LEFT: Context breadcrumb / Page title */}
          <div className="header-left-title">
            <h2 className="header-role-title">
              {isRecruiter ? 'Recruiter Command Center' : 'Explore Opportunities'}
            </h2>
          </div>

          {/* CENTER: Exact Image 1 Segmented Pill Toggle Switch */}
          <div className="header-pill-toggle-container">
            <div className="role-switch-pill" role="tablist" aria-label="Portal Mode Switcher">
              {/* For Job Seekers Tab */}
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

              {/* For Recruiters Tab */}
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

          {/* RIGHT: Notifications & User Avatar */}
          <div className="header-right-actions">
            <Link to={isRecruiter ? '/recruiter/messages' : '/messages'} className="notif-badge-btn" title="Messages">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <span className="notif-dot-count">{ctx.unread || 3}</span>
            </Link>

            <div className="user-profile-badge">
              <div className="user-avatar-circle">
                {isRecruiter ? 'HR' : 'AM'}
              </div>
              <div className="user-meta hide-s">
                <span className="user-name">{isRecruiter ? 'Talent Team' : 'Aarav Mehta'}</span>
                <span className="user-role">{isRecruiter ? 'Northwind Labs' : 'Frontend Engineer'}</span>
              </div>
            </div>
          </div>
        </header>

        {/* PAGE CONTENT */}
        <main className="custom-content-wrapper">
          <Outlet context={ctx} />
        </main>
      </div>
    </div>
  )
}
