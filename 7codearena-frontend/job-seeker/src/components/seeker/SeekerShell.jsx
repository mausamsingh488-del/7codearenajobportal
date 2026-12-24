import { useState, useEffect, useMemo, useRef } from 'react'
import { NavLink, Link, useNavigate } from 'react-router-dom'
import { api } from '../../utils/api.js'
import { isSeekerNavVisible } from '../../config/featureFlags.js'
import { readSidebarCollapsed, writeSidebarCollapsed } from '../../utils/sidebarState.js'
import { getSidebarMode, useViewportWidth } from '../../utils/breakpoints.js'
import { useScrollLock } from '../../utils/scrollLock.js'
import { RIcon } from '../recruiter/RecruiterIcons.jsx'
import { BrandMark } from '../BrandMark.jsx'
import AICopilotWidget from './AICopilotWidget.jsx'
import PortalFooter from '../PortalFooter.jsx'

const SEEKER_NAV_GROUPS = [
  {
    label: 'DISCOVER',
    items: [
      { to: '/', label: 'Dashboard', shortLabel: 'Home', icon: 'dashboard', end: true },
      { to: '/jobs', label: 'Find Jobs', shortLabel: 'Jobs', icon: 'search' },
      { to: '/smart-matches', label: 'Smart Matches', shortLabel: 'Matches', icon: 'sparkles', badge: 'AI' },
      { to: '/saved', label: 'Saved Jobs', shortLabel: 'Saved', icon: 'award' },
      { to: '/job-alerts', label: 'Job Alerts', shortLabel: 'Alerts', icon: 'bell' },
      { to: '/companies', label: 'Companies', shortLabel: 'Companies', icon: 'building' },
      { to: '/salary-insights', label: 'Salary & Reviews', shortLabel: 'Salaries', icon: 'chart' }
    ]
  },
  {
    label: 'APPLY & TRACK',
    items: [
      { to: '/applications', label: 'My Applications', shortLabel: 'Applied', icon: 'briefcase' },
      { to: '/interviews', label: 'Interviews', shortLabel: 'Interview', icon: 'calendar' },
      { to: '/messages', label: 'Messages', shortLabel: 'Chat', icon: 'message' }
    ]
  },
  {
    label: 'PORTFOLIO & RESUME',
    items: [
      { to: '/profile', label: 'My Profile', shortLabel: 'Profile', icon: 'users', pinBottom: true },
      { to: '/resume-studio', label: 'Resume Studio & ATS', shortLabel: 'Resume', icon: 'sparkles', badge: 'AI' },
      { to: '/portfolio', label: 'Public Portfolio', shortLabel: 'Portfolio', icon: 'award' },
      { to: '/documents', label: 'Documents & Files', shortLabel: 'Docs', icon: 'layers' },
      { to: '/certificates', label: 'Certificates', shortLabel: 'Certs', icon: 'checkCircle' }
    ]
  },
  {
    label: 'AI & PRACTICE',
    items: [
      { to: '/guidance', label: 'Career Guidance', shortLabel: 'Guidance', icon: 'pipeline' }
    ]
  },
  {
    label: 'ACCOUNT',
    items: [
      { to: '/referrals', label: 'Referrals', shortLabel: 'Referrals', icon: 'team' },
      { to: '/settings', label: 'Settings', shortLabel: 'Settings', icon: 'settings', pinBottom: true },
      { to: '/help', label: 'Help & Support', shortLabel: 'Help', icon: 'shield' },
      { to: '/recruiter', label: 'Recruiter Suite', shortLabel: 'Recruiter', icon: 'building', badge: 'Switch', recruiterOnly: true }
    ]
  }
]

export default function SeekerShell({
  children,
  jobs = [],
  apps = [],
  apply = null,
  profile = null,
  canAccessRecruiter = false,
  centerSlot = null,
  authSlot = null,
  statusBanners = null,
  initialCollapsed = null
}) {
  const navigate = useNavigate()
  const viewportWidth = useViewportWidth()
  const sidebarMode = getSidebarMode(viewportWidth)
  const prevModeRef = useRef(sidebarMode)
  const [collapsed, setCollapsed] = useState(() =>
    typeof initialCollapsed === 'boolean' ? initialCollapsed : readSidebarCollapsed('7ca_seeker_collapsed')
  )
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [notifError, setNotifError] = useState('')
  const hasAuthToken = Boolean(api.getAuthToken?.())

  useEffect(() => {
    if (typeof initialCollapsed === 'boolean') return
    if (prevModeRef.current !== sidebarMode) {
      prevModeRef.current = sidebarMode
      if (sidebarMode === 'rail') setCollapsed(true)
      else if (sidebarMode === 'expanded') setCollapsed(false)
      if (sidebarMode !== 'drawer') setMobileOpen(false)
    }
  }, [sidebarMode, initialCollapsed])

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev
      writeSidebarCollapsed('7ca_seeker_collapsed', next)
      return next
    })
  }

  useScrollLock(mobileOpen)

  useEffect(() => {
    if (!api.getAuthToken?.()) {
      setNotifications([])
      return
    }
    api.getNotifications().then(data => {
      const list = Array.isArray(data) ? data : (data?.notifications || [])
      setNotifications(list)
      setNotifError('')
    }).catch(() => {
      setNotifError('Could not load alerts.')
    })
  }, [hasAuthToken])

  const unreadCount = notifications.filter(n => !n.read).length

  const markNotifState = async (id, nextRead) => {
    const prevList = notifications
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: nextRead } : n)))
    try {
      if (nextRead) await api.markNotificationRead(id)
      else await api.markNotificationUnread(id)
    } catch {
      setNotifications(prevList)
    }
  }

  const markAllRead = async () => {
    const prevList = notifications
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
    try {
      await api.markAllNotificationsRead()
    } catch {
      setNotifications(prevList)
    }
  }

  const deleteNotif = async (e, id) => {
    e.stopPropagation()
    const prevList = notifications
    setNotifications(prev => prev.filter(n => n.id !== id))
    try {
      await api.deleteNotification(id)
    } catch {
      setNotifications(prevList)
    }
  }

  const matchedJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    return jobs.filter(j =>
      (j.title || '').toLowerCase().includes(q) ||
      (j.company || '').toLowerCase().includes(q) ||
      (j.loc || '').toLowerCase().includes(q) ||
      (j.skills || []).some(s => s.toLowerCase().includes(q))
    ).slice(0, 6)
  }, [searchQuery, jobs])

  return (
    <div className="rc-shell sk-shell">
      {mobileOpen && (
        <div
          className="rc-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside className={`rc-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="rc-sidebar-head">
          <Link to="/" className="rc-brand" title="7CodeArena Job Seeker">
            <BrandMark size={34} alt="" />
            <div className="rc-brand-text">
              <span className="rc-brand-name">7CodeArena</span>
              <span className="rc-brand-sub">Career Platform</span>
            </div>
          </Link>
          <button
            type="button"
            className="rc-collapse-btn rc-hide-sm"
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            <RIcon name={collapsed ? 'chevronRight' : 'chevronLeft'} size={15} />
          </button>
        </div>

        <nav className="rc-sidebar-scroll" data-scroll-container="sidebar" aria-label="Job Seeker Navigation">
          {SEEKER_NAV_GROUPS.map((group, groupIdx) => {
            const visibleItems = group.items.filter(
              (item) => (!item.recruiterOnly || canAccessRecruiter) && isSeekerNavVisible(item.to) && !item.pinBottom
            )
            if (visibleItems.length === 0) return null
            return (
              <div key={group.label} className="rc-nav-group">
                {collapsed ? (
                  groupIdx > 0 && (
                    <div
                      className="rc-nav-divider"
                      data-group-tooltip={group.label}
                      title={group.label}
                      aria-hidden="true"
                    />
                  )
                ) : (
                  <div className="rc-nav-group-label">{group.label}</div>
                )}
                {visibleItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    data-tooltip={item.label}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) => `rc-nav-link ${isActive ? 'active' : ''}`}
                    onClick={() => setMobileOpen(false)}
                  >
                    <span className="rc-nav-icon"><RIcon name={item.icon} size={collapsed ? 22 : 17} /></span>
                    <span className="rc-nav-label">{collapsed ? (item.shortLabel || item.label) : item.label}</span>
                    {!collapsed && item.badge && <span className="rc-nav-badge">{item.badge}</span>}
                  </NavLink>
                ))}
              </div>
            )
          })}
        </nav>

        <div className="rc-sidebar-foot" aria-label="Profile and Settings">
          {SEEKER_NAV_GROUPS.flatMap((g) => g.items)
            .filter((item) => item.pinBottom && isSeekerNavVisible(item.to))
            .map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                data-tooltip={item.label}
                title={collapsed ? item.label : undefined}
                className={({ isActive }) => `rc-nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMobileOpen(false)}
              >
                <span className="rc-nav-icon"><RIcon name={item.icon} size={collapsed ? 22 : 17} /></span>
                <span className="rc-nav-label">{collapsed ? (item.shortLabel || item.label) : item.label}</span>
              </NavLink>
            ))}
        </div>
      </aside>

      <div className="rc-main">
        <header className="rc-topbar">
          <div className="rc-topbar-left">
            <button
              type="button"
              className="rc-mobile-menu-btn"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label="Open menu"
            >
              ☰
            </button>

            <div className="rc-search-wrap">
              <div className="rc-search-box">
                <RIcon name="search" size={15} />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  placeholder="Search jobs, companies, skills..."
                  aria-label="Search jobs and companies"
                />
              </div>

              {searchFocused && searchQuery.trim() && (
                <div className="rc-search-results" role="listbox">
                  {matchedJobs.length === 0 ? (
                    <div style={{ padding: 12, fontSize: 12.5, color: '#667085' }}>
                      No matching jobs for &quot;{searchQuery}&quot;
                    </div>
                  ) : (
                    <>
                      <div className="rc-search-section">Jobs &amp; Internships</div>
                      {matchedJobs.map(j => (
                        <button
                          key={j.id}
                          type="button"
                          className="rc-search-item"
                          onMouseDown={() => navigate(`/jobs?q=${encodeURIComponent(j.title)}`)}
                        >
                          <span><strong>{j.title}</strong> · {j.company}</span>
                          <span className="rc-badge info">{j.pay}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {centerSlot && <div className="rc-topbar-center">{centerSlot}</div>}

          <div className="rc-topbar-right">
            <div className="rc-company-wrap">
              <button
                type="button"
                className="rc-icon-btn"
                aria-label="Notifications"
                onClick={() => setNotifOpen(!notifOpen)}
              >
                <RIcon name="bell" size={17} />
                {unreadCount > 0 && <span className="rc-notif-count">{unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="rc-popover">
                  <div className="rc-popover-head">
                    <span>Alerts &amp; Updates ({unreadCount} unread)</span>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {unreadCount > 0 && (
                        <button type="button" className="link" style={{ background: 'none', border: 0, cursor: 'pointer', fontSize: 11.5 }} onClick={markAllRead}>
                          Mark all read
                        </button>
                      )}
                      <Link to="/job-alerts" className="link" onClick={() => setNotifOpen(false)}>Alerts</Link>
                    </div>
                  </div>
                  <div className="rc-popover-body">
                    {!api.getAuthToken?.() ? (
                      <div style={{ padding: 16, textAlign: 'center', fontSize: 12.5, color: '#667085' }}>
                        Sign in to view your personalized notifications.
                      </div>
                    ) : notifError ? (
                      <div style={{ padding: 16, textAlign: 'center', fontSize: 12.5, color: '#B42318' }}>
                        {notifError}
                      </div>
                    ) : notifications.length === 0 ? (
                      <div style={{ padding: 16, textAlign: 'center', fontSize: 12.5, color: '#667085' }}>
                        No new alerts!
                      </div>
                    ) : (
                      notifications.slice(0, 6).map(n => (
                        <div
                          key={n.id}
                          className="rc-notif-item"
                          style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}
                        >
                          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', textAlign: 'left', flex: 1 }}>
                            <span className={`rc-notif-dot ${n.read ? 'read' : ''}`} />
                            <div>
                              <div style={{ fontSize: 12.5, fontWeight: n.read ? 500 : 700, color: '#101828' }}>
                                {n.title}
                              </div>
                              <div style={{ fontSize: 11, color: '#667085' }}>{n.time}</div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <button
                              type="button"
                              aria-label={n.read ? `Mark alert ${n.id} unread` : `Mark alert ${n.id} read`}
                              onClick={() => markNotifState(n.id, !n.read)}
                              style={{ background: 'none', border: '1px solid #D0D5DD', borderRadius: 6, cursor: 'pointer', color: '#344054', fontSize: 10.5, padding: '2px 6px' }}
                            >
                              {n.read ? 'Unread' : 'Read'}
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete alert ${n.id}`}
                              title="Dismiss"
                              onClick={(e) => deleteNotif(e, n.id)}
                              style={{ background: 'none', border: 0, cursor: 'pointer', color: '#98A2B3', fontSize: 12, padding: '0 4px' }}
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link to="/jobs" className="rc-btn primary rc-hide-sm">
              <RIcon name="search" size={14} /> Find Jobs
            </Link>

            {authSlot}
          </div>
        </header>

        {statusBanners}

        <div className="rc-main-scroll" data-scroll-container="main">
          <main className="rc-content">{children}</main>
          <PortalFooter mode="seeker" />
        </div>
      </div>
      <AICopilotWidget jobs={jobs} apps={apps} apply={apply} profile={profile} />
    </div>
  )
}
