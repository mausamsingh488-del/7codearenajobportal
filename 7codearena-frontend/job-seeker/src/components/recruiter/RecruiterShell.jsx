import { useState, useEffect, useMemo, useRef } from 'react'
import { NavLink, Link, useNavigate } from 'react-router-dom'
import { api } from '../../utils/api.js'
import { readSidebarCollapsed, writeSidebarCollapsed } from '../../utils/sidebarState.js'
import { getSidebarMode, useViewportWidth } from '../../utils/breakpoints.js'
import { useScrollLock } from '../../utils/scrollLock.js'
import { RIcon } from './RecruiterIcons.jsx'
import { BrandMark } from '../BrandMark.jsx'
import PortalFooter from '../PortalFooter.jsx'

export function getNavGroups(basePath = '/recruiter', isSuperAdmin = false, isAdmin = false) {
  const p = basePath
  const groups = [
    {
      label: 'WORKSPACE',
      items: [
        { to: p || '/', label: 'Dashboard', shortLabel: 'Home', icon: 'dashboard', end: true },
        { to: `${p}/post-job`, label: 'Post a Job', shortLabel: 'Post Job', icon: 'plusCircle' },
        { to: `${p}/jobs`, label: 'Manage Jobs', shortLabel: 'Jobs', icon: 'briefcase' },
        { to: `${p}/applicants`, label: 'Applicants', shortLabel: 'Applicants', icon: 'users' },
        { to: `${p}/shortlisted`, label: 'Hiring Pipeline', shortLabel: 'Pipeline', icon: 'pipeline' }
      ]
    },
    {
      label: 'TALENT',
      items: [
        { to: `${p}/find-candidates`, label: 'Find Candidates', shortLabel: 'Talent', icon: 'search' },
        { to: `${p}/talent-pool`, label: 'Talent Pool', shortLabel: 'Pool', icon: 'layers' },
        { to: `${p}/assessments`, label: 'Assessments', shortLabel: 'Tests', icon: 'code' },
        { to: `${p}/campus-hiring`, label: 'Campus Hiring', shortLabel: 'Campus', icon: 'campus', badge: 'Hub' }
      ]
    },
    {
      label: 'COMMUNICATION',
      items: [
        { to: `${p}/interviews`, label: 'Interviews', shortLabel: 'Interview', icon: 'calendar' },
        { to: `${p}/messages`, label: 'Messages', shortLabel: 'Chat', icon: 'message' }
      ]
    },
    {
      label: 'INSIGHTS',
      items: [
        { to: `${p}/analytics`, label: 'Analytics & Reports', shortLabel: 'Analytics', icon: 'chart' }
      ]
    },
    {
      label: 'COMPANY',
      items: [
        { to: `${p}/company`, label: 'Company Profile', shortLabel: 'Company', icon: 'building', pinBottom: true },
        { to: `${p}/team`, label: 'Team Members', shortLabel: 'Team', icon: 'team' },
        { to: `${p}/subscription`, label: 'Subscription', shortLabel: 'Billing', icon: 'creditCard' },
        { to: `${p}/settings`, label: 'Settings', shortLabel: 'Settings', icon: 'settings', pinBottom: true }
      ]
    }
  ]

  if ((isSuperAdmin || isAdmin) && p === '/recruiter') {
    groups.push({
      label: 'GOVERNANCE',
      items: [
        { to: `${p}/superadmin`, label: 'Admin Panel', shortLabel: 'Admin', icon: 'shield', badge: isSuperAdmin ? 'Master' : 'Admin' }
      ]
    })
  }
  return groups
}

export default function RecruiterShell({
  children,
  basePath = '/recruiter',
  candidates = [],
  jobs = [],
  centerSlot = null,
  authSlot = null,
  isSuperAdmin = false,
  isAdmin = false,
  companyStatusBanner = null,
  initialCollapsed = null
}) {
  const navigate = useNavigate()
  const viewportWidth = useViewportWidth()
  const sidebarMode = getSidebarMode(viewportWidth)
  const prevModeRef = useRef(sidebarMode)
  const [collapsed, setCollapsed] = useState(() =>
    typeof initialCollapsed === 'boolean' ? initialCollapsed : readSidebarCollapsed('7ca_sidebar_collapsed')
  )
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchFocused, setSearchFocused] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [companyOpen, setCompanyOpen] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [company, setCompany] = useState({ name: '7CodeArena Technologies', status: 'Verified' })

  const navGroups = useMemo(() => getNavGroups(basePath, isSuperAdmin, isAdmin), [basePath, isSuperAdmin, isAdmin])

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
      writeSidebarCollapsed('7ca_sidebar_collapsed', next)
      return next
    })
  }

  useScrollLock(mobileOpen)

  useEffect(() => {
    api.getNotifications().then(data => {
      if (Array.isArray(data)) setNotifications(data)
    }).catch(() => {})
    api.getCompany().then(data => {
      if (data && data.name) setCompany(data)
    }).catch(() => {})
  }, [])

  const unreadCount = notifications.filter(n => !n.read).length

  const toggleNotif = async (id) => {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read: !n.read } : n)))
    try { await api.toggleNotification(id) } catch {}
  }

  const markAllRead = async () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })))
    try { await api.markAllNotificationsRead() } catch {}
  }

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return { cands: [], jobs: [] }
    const matchedCands = candidates.filter(c => {
      const sk = Array.isArray(c.skills) ? c.skills.join(' ') : Object.keys(c.skills || {}).join(' ')
      return (c.name || '').toLowerCase().includes(q) ||
        (c.role || '').toLowerCase().includes(q) ||
        sk.toLowerCase().includes(q)
    }).slice(0, 4)

    const matchedJobs = jobs.filter(j =>
      (j.title || '').toLowerCase().includes(q) ||
      (j.dept || '').toLowerCase().includes(q)
    ).slice(0, 4)

    return { cands: matchedCands, jobs: matchedJobs }
  }, [searchQuery, candidates, jobs])

  const workspaces = [
    {
      name: company.name || '7CodeArena Technologies',
      status: company.verificationStatus || company.status || 'Verified'
    }
  ]

  return (
    <div className="rc-shell">
      {mobileOpen && (
        <div
          className="rc-sidebar-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}
      {/* Collapsible Grouped Left Sidebar */}
      <aside className={`rc-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
        <div className="rc-sidebar-head">
          <Link to={basePath || '/'} className="rc-brand" title="7CodeArena Recruiter">
            <BrandMark size={34} alt="" />
            <div className="rc-brand-text">
              <span className="rc-brand-name">7CodeArena</span>
              <span className="rc-brand-sub">Recruiter Suite</span>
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

        <nav className="rc-sidebar-scroll" data-scroll-container="sidebar" aria-label="Recruiter Navigation">
          {navGroups.map((group, groupIdx) => {
            const scrollItems = group.items.filter((item) => !item.pinBottom)
            if (scrollItems.length === 0) return null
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
                {scrollItems.map((item) => (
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

        <div className="rc-sidebar-foot" aria-label="Company Profile and Settings">
          {navGroups.flatMap((g) => g.items)
            .filter((item) => item.pinBottom)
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

      {/* Main Command Area */}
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

            {/* Global Search */}
            <div className="rc-search-wrap">
              <div className="rc-search-box">
                <RIcon name="search" size={15} />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  placeholder="Search candidates, jobs, skills..."
                  aria-label="Global recruiter search"
                />
                <span className="rc-search-kbd rc-hide-sm">⌘K</span>
              </div>

              {searchFocused && searchQuery.trim() && (
                <div className="rc-search-results" role="listbox">
                  {searchResults.cands.length === 0 && searchResults.jobs.length === 0 ? (
                    <div style={{ padding: 12, fontSize: 12.5, color: '#667085' }}>
                      No matching candidates or jobs for &quot;{searchQuery}&quot;
                    </div>
                  ) : (
                    <>
                      {searchResults.cands.length > 0 && (
                        <>
                          <div className="rc-search-section">Candidates</div>
                          {searchResults.cands.map(c => (
                            <button
                              key={'c-' + c.id}
                              type="button"
                              className="rc-search-item"
                              onMouseDown={() => navigate(`${basePath}/applicants?candidate=${c.id}`)}
                            >
                              <span><strong>{c.name}</strong> · {c.role}</span>
                              <span className="rc-badge info">{c.status}</span>
                            </button>
                          ))}
                        </>
                      )}
                      {searchResults.jobs.length > 0 && (
                        <>
                          <div className="rc-search-section">Jobs</div>
                          {searchResults.jobs.map(j => (
                            <button
                              key={'j-' + j.id}
                              type="button"
                              className="rc-search-item"
                              onMouseDown={() => navigate(`${basePath}/jobs`)}
                            >
                              <span><strong>{j.title}</strong> · {j.dept}</span>
                              <span className="rc-badge ok">{j.apps || 0} apps</span>
                            </button>
                          ))}
                        </>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {centerSlot && <div className="rc-topbar-center">{centerSlot}</div>}

          <div className="rc-topbar-right">
            {/* Company Profile Switcher */}
            <div className="rc-company-wrap rc-hide-sm">
              <button
                type="button"
                className="rc-company-btn"
                onClick={() => { setCompanyOpen(!companyOpen); setNotifOpen(false) }}
                aria-expanded={companyOpen}
              >
                <span className="rc-company-dot" />
                <span style={{ maxWidth: 150, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {workspaces[0].name}
                </span>
                <span style={{ fontSize: 10 }}>▼</span>
              </button>

              {companyOpen && (
                <div className="rc-popover" style={{ width: 'min(260px, calc(100vw - 24px))' }}>
                  <div className="rc-popover-head">
                    <span>Company Workspace</span>
                    <span className={`rc-badge ${workspaces[0].status === 'Verified' || workspaces[0].status === 'Approved' ? 'ok' : 'warn'}`}>{workspaces[0].status}</span>
                  </div>
                  <div className="rc-popover-body">
                    <div className="rc-notif-item" style={{ cursor: 'default' }}>
                      <span className="rc-notif-dot" />
                      <div>
                        <div style={{ fontWeight: 650, fontSize: 12.5 }}>{workspaces[0].name}</div>
                        <div style={{ fontSize: 11, color: '#667085' }}>Verification: {workspaces[0].status}</div>
                      </div>
                    </div>
                    <div style={{ borderTop: '1px solid #EAEEF2', marginTop: 6, paddingTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <Link
                        to={`${basePath}/company`}
                        className="rc-btn sm"
                        style={{ width: '100%' }}
                        onClick={() => setCompanyOpen(false)}
                      >
                        Edit Company Profile
                      </Link>
                      <Link
                        to={`${basePath}/campus-hiring`}
                        className="rc-btn sm"
                        style={{ width: '100%' }}
                        onClick={() => setCompanyOpen(false)}
                      >
                        Campus Hiring Hub
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Notifications Bell */}
            <div className="rc-company-wrap">
              <button
                type="button"
                className="rc-icon-btn"
                aria-label="Notifications"
                onClick={() => { setNotifOpen(!notifOpen); setCompanyOpen(false) }}
              >
                <RIcon name="bell" size={17} />
                {unreadCount > 0 && <span className="rc-notif-count">{unreadCount}</span>}
              </button>

              {notifOpen && (
                <div className="rc-popover">
                  <div className="rc-popover-head">
                    <span>Notifications ({unreadCount} unread)</span>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      {unreadCount > 0 && (
                        <button type="button" className="link" style={{ background: 'none', border: 0, cursor: 'pointer', fontSize: 11.5 }} onClick={markAllRead}>
                          Mark all read
                        </button>
                      )}
                      <Link to={`${basePath}/messages`} className="link" onClick={() => setNotifOpen(false)}>Inbox</Link>
                    </div>
                  </div>
                  <div className="rc-popover-body">
                    {notifications.length === 0 ? (
                      <div style={{ padding: 16, textAlign: 'center', fontSize: 12.5, color: '#667085' }}>
                        All caught up!
                      </div>
                    ) : (
                      notifications.slice(0, 6).map(n => (
                        <button
                          key={n.id}
                          type="button"
                          className="rc-notif-item"
                          onClick={() => toggleNotif(n.id)}
                        >
                          <span className={`rc-notif-dot ${n.read ? 'read' : ''}`} />
                          <div>
                            <div style={{ fontSize: 12.5, fontWeight: n.read ? 500 : 700, color: '#101828' }}>
                              {n.title}
                            </div>
                            <div style={{ fontSize: 11, color: '#667085' }}>{n.time}</div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link to={`${basePath}/post-job`} className="rc-btn primary rc-hide-sm">
              <RIcon name="plusCircle" size={15} /> Post a Job
            </Link>

            {authSlot}
          </div>
        </header>

        {companyStatusBanner}

        <div className="rc-main-scroll" data-scroll-container="main">
          <main className="rc-content">{children}</main>
          <PortalFooter mode="recruiter" basePath={basePath} />
        </div>
      </div>
    </div>
  )
}
