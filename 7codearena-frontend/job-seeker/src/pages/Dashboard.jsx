import { useState, useEffect, useCallback } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { FEATURE_FLAGS } from '../config/featureFlags.js'
import { api } from '../utils/api.js'
import { RIcon } from '../components/recruiter/RecruiterIcons.jsx'

const STATUS_BADGE = {
  Applied: 'info',
  'Under Review': 'warn',
  Shortlisted: 'ok',
  Interview: 'primary',
  Selected: 'ok',
  Hired: 'ok',
  Rejected: 'bad',
  Withdrawn: ''
}

export default function Dashboard() {
  const { jobs = [], apps = [], saved = [], toggleSave, profile, interviews: ctxInterviews = [] } = useOutletContext() || {}
  const { currentUser, userProfile } = useAuth() || {}
  const [overview, setOverview] = useState(null)
  const [overviewError, setOverviewError] = useState('')
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))

  const loadOverview = useCallback(async () => {
    if (!api.getAuthToken?.()) {
      setLoading(false)
      return
    }
    try {
      const data = await api.getSeekerOverview()
      if (data) setOverview(data)
      setOverviewError('')
    } catch (err) {
      setOverviewError(err.message || 'Could not refresh personalized overview.')
      console.warn('Seeker overview notice:', err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadOverview()
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      loadOverview()
    }, 30000)
    return () => clearInterval(timer)
  }, [loadOverview])

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })

  const hasContact = Boolean(profile?.name && profile?.email && profile?.headline)
  const hasEdu = Boolean(profile?.education?.college && profile?.education?.degree)
  const hasSkills = Array.isArray(profile?.skills) && profile.skills.length >= 3
  const hasLinks = Boolean(profile?.links?.github || profile?.links?.linkedin)
  const localChecklist = [
    { key: 'contact', label: 'Contact & headline', done: hasContact },
    { key: 'education', label: 'Education added', done: hasEdu },
    { key: 'skills', label: 'Technical skills', done: hasSkills },
    { key: 'links', label: 'Portfolio links', done: hasLinks }
  ]
  const localCompletion = Math.round((localChecklist.filter(i => i.done).length / localChecklist.length) * 100)

  const pickRealName = (...vals) =>
    vals
      .map((v) => String(v || '').trim())
      .find((v) => v && !['user', 'candidate'].includes(v.toLowerCase())) || ''

  const emailFallback = String(profile?.email || userProfile?.email || currentUser?.email || '').split('@')[0]
  const resolvedName =
    pickRealName(overview?.profileSummary?.name, profile?.name, userProfile?.name, currentUser?.displayName, emailFallback) ||
    'Job Seeker'

  const prof = overview?.profileSummary
    ? { ...overview.profileSummary, name: pickRealName(overview.profileSummary.name) || resolvedName }
    : {
        name: resolvedName,
        headline: profile?.headline || 'Software Engineer',
        college: profile?.education?.college || '',
        skills: Array.isArray(profile?.skills) ? profile.skills : [],
        completion: localCompletion,
        checklist: localChecklist,
        resumeScore: hasSkills || hasLinks || hasContact ? Math.min(100, (hasContact ? 15 : 0) + (hasSkills ? 20 : 0) + (hasLinks ? 15 : 0)) : null,
        hasResumeData: Boolean(hasSkills || hasLinks || hasContact),
        resumesCount: 0
      }

  const appStats = overview?.applicationStats || {
    total: apps.length,
    underReview: apps.filter(a => a.status === 'Under Review' || a.status === 'Applied').length,
    shortlisted: apps.filter(a => a.status === 'Shortlisted').length,
    savedCount: saved.length
  }

  const recommendedJobs = overview?.recommendedJobs?.length
    ? overview.recommendedJobs
    : jobs.filter(j => !j.status || ['active', 'open'].includes(j.status.toLowerCase())).slice(0, 4)

  const upcomingInterviews = Array.isArray(overview?.upcomingInterviews)
    ? overview.upcomingInterviews
    : ctxInterviews
  const recommendedSkills = Array.isArray(overview?.recommendedSkillsToLearn)
    ? overview.recommendedSkillsToLearn
    : []
  const recentActivities = Array.isArray(overview?.recentActivities)
    ? overview.recentActivities
    : apps.slice(0, 4).map(a => ({
        id: `app-${a.id}`,
        title: `Application ${a.status || 'Applied'}: ${a.role || 'Role'}`,
        subtitle: `${a.company || 'Employer'} · ${a.applied || 'Recent'}`,
        time: a.applied || 'Recent'
      }))
  const savedJobsList = jobs.filter(j => saved.includes(j.id))

  const kpiCards = [
    {
      label: 'Jobs Applied',
      value: appStats.total,
      note: `${appStats.underReview || 0} under review`,
      tone: 'info',
      icon: 'briefcase',
      to: '/applications'
    },
    {
      label: 'Shortlisted',
      value: appStats.shortlisted,
      note: 'Employer shortlisted',
      tone: 'ok',
      icon: 'checkCircle',
      to: '/applications'
    },
    {
      label: 'Upcoming Interviews',
      value: upcomingInterviews.length,
      note: 'Scheduled rounds',
      tone: 'info',
      icon: 'calendar',
      to: '/interviews'
    },
    {
      label: 'Saved Jobs',
      value: saved.length,
      note: 'Bookmarked roles',
      tone: '',
      icon: 'award',
      to: '/saved'
    },
    ...(FEATURE_FLAGS.SHOW_RESUME_STUDIO
      ? [
          {
            label: 'Resume Score',
            value: prof.hasResumeData === false || prof.resumeScore === null || prof.resumeScore === undefined ? '—' : `${prof.resumeScore}%`,
            note: prof.hasResumeData === false || prof.resumeScore === null || prof.resumeScore === undefined
              ? 'Add resume or skills'
              : `${prof.resumesCount || 0} uploaded`,
            tone: (prof.resumeScore || 0) >= 70 ? 'ok' : 'warn',
            icon: 'layers',
            to: '/documents'
          }
        ]
      : []),
    {
      label: 'Active Job Alerts',
      value: overview?.alertsCount ?? overview?.alertsSummary?.activeAlerts ?? 0,
      note: `${overview?.unreadNotificationsCount ?? 0} unread alerts`,
      tone: 'info',
      icon: 'bell',
      to: '/job-alerts'
    }
  ]

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {!api.getAuthToken?.() && (
        <div className="rc-badge info" role="status" style={{ padding: '8px 14px', alignSelf: 'flex-start' }}>
          You are viewing public openings in Guest Mode. Sign in to track applications, saved jobs, interviews, and AI recommendations.
        </div>
      )}
      {overviewError && (
        <div className="rc-badge warn" role="alert" style={{ padding: '8px 14px', alignSelf: 'flex-start' }}>
          {overviewError}
        </div>
      )}
      {/* Welcome & Profile Completion Summary */}
      <section className="sk-welcome-grid" aria-label="Candidate Overview">
        <div>
          <span className="rc-welcome-eyebrow">
            <RIcon name="sparkles" size={12} /> {today}
          </span>
          <h1 style={{ margin: 0, fontSize: 23, fontWeight: 800, color: '#101828', letterSpacing: '-0.02em' }}>
            Welcome back, {prof.name}
          </h1>
          <p style={{ margin: '5px 0 0', fontSize: 13.5, color: '#475467' }}>
            {prof.headline}{prof.college ? ` · ${prof.college}` : ''} · Discover → Practice → Apply → Get Hired
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
            <Link to="/jobs" className="rc-btn primary">
              <RIcon name="search" size={14} /> Explore Jobs
            </Link>
            <Link to="/smart-matches" className="rc-btn accent">
              <RIcon name="sparkles" size={14} /> Smart Matches
            </Link>
            <Link to="/profile" className="rc-btn">Complete Profile</Link>
          </div>
        </div>

        <div className="sk-completion-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: '#344054' }}>Profile Completion</span>
            <strong style={{ fontSize: 16, color: '#3A0F34' }}>{loading && !overview ? '—' : `${prof.completion}%`}</strong>
          </div>
          <div className="sk-progress-track">
            <div className="sk-progress-fill" style={{ width: `${prof.completion}%` }} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
            {(prof.checklist || []).slice(0, 4).map(item => (
              <span key={item.key} className={`rc-badge ${item.done ? 'ok' : 'warn'}`} style={{ fontSize: 10.5 }}>
                {item.done ? '✓' : '○'} {item.label}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 6 Dynamic KPI Cards */}
      <section className="rc-kpi-grid" aria-label="Job Seeker Statistics">
        {kpiCards.map(c => (
          <Link key={c.label} to={c.to} className="rc-kpi-card">
            <div className="rc-kpi-top">
              <span className="rc-kpi-label">{c.label}</span>
              <span className={`rc-kpi-icon ${c.tone === 'info' ? 'accent' : ''}`}>
                <RIcon name={c.icon} size={15} />
              </span>
            </div>
            <div className="rc-kpi-val">{loading && !overview ? '—' : c.value}</div>
            <div className="rc-kpi-meta">
              <span>{c.note}</span>
              {c.tone && <span className={`rc-delta-pill ${c.tone}`}>Live</span>}
            </div>
          </Link>
        ))}
      </section>

      {/* Main Split: Recommended Jobs + Right Column (Interviews, Skills to Learn, Resume Score) */}
      <div className="rc-grid-main">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Recommended Jobs & Internships */}
          <section className="rc-card" aria-label="Recommended Jobs and Internships">
            <div className="rc-card-head">
              <div className="rc-card-title-wrap">
                <RIcon name="sparkles" size={18} />
                <div>
                  <h2 className="rc-card-title">Recommended Jobs &amp; Internships</h2>
                  <div className="rc-card-sub">Ranked by skill overlap, location preference &amp; employer verification</div>
                </div>
              </div>
              <Link to="/smart-matches" className="rc-btn sm">All Matches</Link>
            </div>

            {recommendedJobs.length === 0 ? (
              <p className="muted">Add technical skills to your profile to unlock personalized recommendations.</p>
            ) : (
              <div className="rc-grid-2">
                {recommendedJobs.slice(0, 4).map(j => {
                  const isSaved = saved.includes(j.id)
                  const score = j.matchScore || j.match
                  return (
                    <article key={j.id} className="rc-cand-card">
                      <div className="rc-cand-top">
                        <div>
                          <div style={{ fontWeight: 750, fontSize: 14, color: '#101828' }}>{j.title}</div>
                          <div style={{ fontSize: 12, color: '#667085' }}>
                            {j.company} {j.verified ? '· Verified' : ''} · {j.loc} ({j.mode})
                          </div>
                        </div>
                        {score && <span className="rc-badge ok">{score}% fit</span>}
                      </div>

                      <div style={{ fontSize: 12.5, fontWeight: 700, color: '#3A0F34' }}>
                        {j.pay} <span style={{ fontWeight: 500, color: '#667085' }}>· {j.type}</span>
                      </div>
                      <div style={{ fontSize: 12, color: '#475467' }}>{j.matchReason || j.why}</div>

                      <div className="rc-cand-actions">
                        <Link to={`/jobs?q=${encodeURIComponent(j.title)}`} className="rc-btn sm primary">
                          View &amp; Apply
                        </Link>
                        <button
                          type="button"
                          className={`rc-btn sm ${isSaved ? 'accent' : ''}`}
                          onClick={() => toggleSave && toggleSave(j.id)}
                        >
                          {isSaved ? 'Saved' : 'Save'}
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>

          {/* Saved Jobs & Recent Applications */}
          <div className="rc-grid-2">
            <section className="rc-card">
              <div className="rc-card-head">
                <h2 className="rc-card-title">Application Activity</h2>
                <Link to="/applications" className="rc-btn sm">Tracker</Link>
              </div>
              {apps.length === 0 ? (
                <p className="muted">No applications submitted yet.</p>
              ) : (
                <div className="rc-activity-list">
                  {apps.slice(0, 4).map(a => {
                    const matchedJob = jobs.find(j => j.id === a.jobId)
                    return (
                      <div key={a.id} className="rc-activity-item">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>{matchedJob?.title || a.role}</div>
                          <div style={{ fontSize: 11.5, color: '#667085' }}>
                            {matchedJob?.company || a.company} · Applied {a.applied}
                          </div>
                        </div>
                        <span className={`rc-badge ${STATUS_BADGE[a.status] || ''}`}>{a.status}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            <section className="rc-card">
              <div className="rc-card-head">
                <h2 className="rc-card-title">Saved Jobs ({savedJobsList.length})</h2>
                <Link to="/saved" className="rc-btn sm">Manage</Link>
              </div>
              {savedJobsList.length === 0 ? (
                <p className="muted">Bookmark interesting roles from Find Jobs to review them here.</p>
              ) : (
                <div className="rc-activity-list">
                  {savedJobsList.slice(0, 4).map(j => (
                    <div key={j.id} className="rc-activity-item">
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{j.title}</div>
                        <div style={{ fontSize: 11.5, color: '#667085' }}>{j.company} · {j.pay}</div>
                      </div>
                      <Link to={`/jobs?q=${encodeURIComponent(j.title)}`} className="rc-btn sm">Open</Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Right Column: Upcoming Interviews, Recommended Skills, Resume Readiness, Recent Activity */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="rc-card">
            <div className="rc-card-head">
              <div className="rc-card-title-wrap">
                <RIcon name="calendar" size={17} />
                <h2 className="rc-card-title">Upcoming Interviews</h2>
              </div>
              <Link to="/interviews" className="rc-btn sm">Schedule</Link>
            </div>
            {upcomingInterviews.length === 0 ? (
              <p className="muted">No interviews scheduled yet.</p>
            ) : (
              <div className="rc-activity-list">
                {upcomingInterviews.slice(0, 3).map(i => (
                  <Link key={i.id || i.time} to="/interviews" className="rc-activity-item">
                    <span className="rc-activity-time">{i.time}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{i.employer || i.role}</div>
                      <div style={{ fontSize: 11.5, color: '#667085' }}>{i.round} · {i.date}</div>
                    </div>
                    <span className="rc-badge info">{i.mode}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <section className="rc-card">
            <div className="rc-card-head">
              <div className="rc-card-title-wrap">
                <RIcon name="code" size={17} />
                <h2 className="rc-card-title">Recommended Skills to Learn</h2>
              </div>
              <Link to="/guidance" className="rc-btn sm">Skill Gap</Link>
            </div>
            <div className="rc-card-sub">Top skills requested in active 7CodeArena jobs missing from your profile:</div>
            {recommendedSkills.length === 0 ? (
              <p className="muted">Your profile already covers the top requested skills!</p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
                {recommendedSkills.map(item => (
                  <span
                    key={item.skill}
                    className="rc-skill-chip"
                    title={`Requested in ${item.demandCount} active jobs`}
                  >
                    + {item.skill} ({item.demandCount} jobs)
                  </span>
                ))}
              </div>
            )}
          </section>

          <section className="rc-card">
            <div className="rc-card-head">
              <h2 className="rc-card-title">
                {FEATURE_FLAGS.SHOW_RESUME_STUDIO ? 'Resume Readiness & Alerts' : 'Documents & Career Alerts'}
              </h2>
              {FEATURE_FLAGS.SHOW_RESUME_STUDIO ? (
                <Link to="/resume-studio" className="rc-btn sm">Resume Studio</Link>
              ) : (
                <Link to="/documents" className="rc-btn sm">Documents</Link>
              )}
            </div>
            {FEATURE_FLAGS.SHOW_RESUME_STUDIO && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                  <span>Current Resume Score</span>
                  <strong style={{ color: '#3A0F34' }}>{prof.resumeScore}/100</strong>
                </div>
                <div className="sk-progress-track">
                  <div className="sk-progress-fill accent" style={{ width: `${prof.resumeScore}%` }} />
                </div>
              </>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Link to="/job-alerts" className="rc-btn sm accent">
                <RIcon name="bell" size={13} /> {overview?.alertsCount ?? overview?.alertsSummary?.activeAlerts ?? 0} Job Alerts
              </Link>
              <Link to="/salary-insights" className="rc-btn sm">
                <RIcon name="chart" size={13} /> Salary Insights
              </Link>
            </div>
          </section>

          <section className="rc-card">
            <div className="rc-card-head">
              <h2 className="rc-card-title">Recent Activity</h2>
              <Link to="/messages" className="rc-btn sm">Inbox</Link>
            </div>
            {recentActivities.length === 0 ? (
              <p className="muted">No recent activity yet.</p>
            ) : (
              <div className="rc-activity-list">
                {recentActivities.slice(0, 4).map(act => (
                  <div key={act.id} className="rc-activity-item">
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 650, fontSize: 12.5 }}>{act.title}</div>
                      <div style={{ fontSize: 11, color: '#667085' }}>{act.subtitle}</div>
                    </div>
                    <span className="rc-badge">{act.time}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
