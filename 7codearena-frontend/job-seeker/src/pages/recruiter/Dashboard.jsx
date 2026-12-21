import { useState, useEffect, useCallback } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { api } from '../../utils/api.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { RIcon } from '../../components/recruiter/RecruiterIcons.jsx'
import AiHiringAssistant from '../../components/recruiter/AiHiringAssistant.jsx'
import HiringFunnel from '../../components/recruiter/HiringFunnel.jsx'
import RecentApplicationsList from '../../components/recruiter/RecentApplicationsList.jsx'
import UpcomingActivitiesCard from '../../components/recruiter/UpcomingActivitiesCard.jsx'
import JobPerformanceCard from '../../components/recruiter/JobPerformanceCard.jsx'
import UniqueModulesSection from '../../components/recruiter/UniqueModulesSection.jsx'
import CandidateProfileModal from '../../components/recruiter/CandidateProfileModal.jsx'

export default function Dashboard({ basePath = '/recruiter' }) {
  const ctx = useOutletContext() || {}
  const { candidates = [], setCandidates, profile } = ctx
  const { userProfile } = useAuth() || {}

  const [overview, setOverview] = useState(null)
  const [jobs, setJobs] = useState([])
  const [interviews, setInterviews] = useState([])
  const [submissions, setSubmissions] = useState([])
  const [campusDrives, setCampusDrives] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [inspectCandidate, setInspectCandidate] = useState(null)

  const loadCommandCenter = useCallback(async () => {
    try {
      const [ovRes, jobsRes, intRes, subRes, cdRes] = await Promise.allSettled([
        api.getRecruiterOverview(),
        api.getJobs({ scope: 'recruiter' }),
        api.getInterviews(),
        api.getSubmissions(),
        api.getCampusDrives()
      ])

      if (ovRes.status === 'fulfilled' && ovRes.value) setOverview(ovRes.value)
      if (jobsRes.status === 'fulfilled' && Array.isArray(jobsRes.value)) setJobs(jobsRes.value)
      if (intRes.status === 'fulfilled' && Array.isArray(intRes.value)) setInterviews(intRes.value)
      if (subRes.status === 'fulfilled' && Array.isArray(subRes.value)) setSubmissions(subRes.value)
      if (cdRes.status === 'fulfilled' && Array.isArray(cdRes.value)) setCampusDrives(cdRes.value)
      setError('')
    } catch (err) {
      setError(err.message || 'Unable to synchronize command center metrics.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCommandCenter()
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      loadCommandCenter()
    }, 30000)
    return () => clearInterval(timer)
  }, [loadCommandCenter])

  const handleUpdateCandidateStatus = async (candId, newStatus) => {
    setActionError('')
    const previous = candidates
    if (setCandidates) {
      setCandidates(prev => prev.map(c => (c.id === candId ? { ...c, status: newStatus } : c)))
    }
    try {
      await api.updateCandidateStatus(candId, newStatus)
      await loadCommandCenter()
    } catch (err) {
      if (setCandidates) setCandidates(previous)
      setActionError(err.message || 'Could not update candidate status.')
    }
  }

  const k = overview?.kpis || {
    activeJobs: jobs.filter(j => j.status === 'Active' || j.status === 'Open').length,
    totalJobs: jobs.length,
    totalApplicants: candidates.length,
    portalApplicationsCount: 0,
    totalJobAppsVolume: jobs.reduce((s, j) => s + (Number(j.apps) || 0), 0),
    shortlisted: candidates.filter(c => c.status === 'Shortlisted').length,
    interviewsScheduled: interviews.filter(i => (i.status || 'Scheduled') === 'Scheduled').length,
    totalInterviews: interviews.length,
    hired: candidates.filter(c => c.status === 'Hired').length,
    pendingReviews: candidates.filter(c => ['new', 'under review', 'pending'].includes((c.status || '').toLowerCase())).length
  }

  const activeJobRatio = k.totalJobs > 0 ? `${Math.round((k.activeJobs / k.totalJobs) * 100)}% of total` : '0 jobs'
  const shortlistRatio = k.totalApplicants > 0 ? `${Math.round((k.shortlisted / k.totalApplicants) * 100)}% rate` : '0% rate'

  const kpiCards = [
    {
      label: 'Active Jobs',
      value: k.activeJobs,
      note: `${k.totalJobs} total posted`,
      delta: activeJobRatio,
      tone: 'ok',
      icon: 'briefcase',
      to: `${basePath}/jobs`
    },
    {
      label: 'Total Applicants',
      value: k.totalApplicants,
      note: `${k.totalJobAppsVolume} across jobs`,
      delta: `${k.portalApplicationsCount} portal`,
      tone: 'info',
      icon: 'users',
      to: `${basePath}/applicants`
    },
    {
      label: 'Shortlisted Candidates',
      value: k.shortlisted,
      note: 'Ready for next round',
      delta: shortlistRatio,
      tone: 'ok',
      icon: 'checkCircle',
      to: `${basePath}/shortlisted`
    },
    {
      label: 'Interviews Scheduled',
      value: k.interviewsScheduled,
      note: `${k.totalInterviews || interviews.length} total rounds`,
      delta: 'Calendar active',
      tone: 'info',
      icon: 'calendar',
      to: `${basePath}/interviews`
    },
    {
      label: 'Candidates Hired',
      value: k.hired,
      note: 'Offers accepted',
      delta: k.totalApplicants > 0 ? `${Math.round((k.hired / k.totalApplicants) * 100)}% yield` : '0%',
      tone: k.hired > 0 ? 'ok' : '',
      icon: 'award',
      to: `${basePath}/applicants?stage=Hired`
    },
    {
      label: 'Pending Reviews',
      value: k.pendingReviews,
      note: 'Awaiting screening',
      delta: k.pendingReviews > 0 ? 'Action needed' : 'All reviewed',
      tone: k.pendingReviews > 0 ? 'warn' : 'ok',
      icon: 'clock',
      to: `${basePath}/applicants?stage=Pending`
    }
  ]

  const quickActions = [
    { label: 'Post a Job', icon: 'plusCircle', to: `${basePath}/post-job` },
    { label: 'Find Candidates', icon: 'search', to: `${basePath}/find-candidates` },
    { label: 'Create Assessment', icon: 'code', to: `${basePath}/assessments?create=true` },
    { label: 'Schedule Interview', icon: 'calendar', to: `${basePath}/interviews?schedule=true` },
    { label: 'Create Campus Drive', icon: 'campus', to: `${basePath}/campus-hiring?create=true` },
    { label: 'View Talent Pool', icon: 'layers', to: `${basePath}/talent-pool` }
  ]

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Welcome Command Banner */}
      <section className="rc-welcome" aria-label="Recruiter Welcome Overview">
        <div>
          <span className="rc-welcome-eyebrow">
            <RIcon name="sparkles" size={12} /> 7CodeArena Command Center
          </span>
          <h1>Good Morning, Talent Team!</h1>
          <p>Here&apos;s your hiring overview.</p>
        </div>
        <div className="rc-welcome-actions">
          <Link to={`${basePath}/find-candidates`} className="rc-btn">
            <RIcon name="search" size={15} /> Find Candidates
          </Link>
          <Link to={`${basePath}/campus-hiring`} className="rc-btn accent">
            <RIcon name="campus" size={15} /> Campus Hub
          </Link>
          <Link to={`${basePath}/post-job`} className="rc-btn primary">
            <RIcon name="plusCircle" size={15} /> Post a Job
          </Link>
        </div>
      </section>

      {userProfile?.status && userProfile.status !== 'approved' && (
        <div className="rc-badge warn" role="alert" style={{ padding: '10px 14px', borderRadius: 10 }}>
          Account Status: <strong>{userProfile.status.toUpperCase()}</strong> —{' '}
          {userProfile.status === 'pending'
            ? 'Pending admin verification before live job publishing is unlocked.'
            : userProfile.status === 'suspended'
            ? 'Your recruiter access is suspended. Contact platform administration.'
            : 'Company verification requires updates before approval.'}
        </div>
      )}

      {(error || actionError) && (
        <div className="rc-badge warn" role="alert" style={{ padding: '10px 14px', borderRadius: 10 }}>
          {error || actionError}
        </div>
      )}

      {/* 6 Dynamic KPI Cards */}
      <section className="rc-kpi-grid" aria-label="Key Hiring Metrics">
        {kpiCards.map((card) => (
          <Link key={card.label} to={card.to} className="rc-kpi-card">
            <div className="rc-kpi-top">
              <span className="rc-kpi-label">{card.label}</span>
              <span className={`rc-kpi-icon ${card.tone === 'info' ? 'accent' : ''}`}>
                <RIcon name={card.icon} size={16} />
              </span>
            </div>
            <div className="rc-kpi-val">{loading && !overview ? '—' : card.value}</div>
            <div className="rc-kpi-meta">
              <span>{card.note}</span>
              <span className={`rc-delta-pill ${card.tone}`}>{card.delta}</span>
            </div>
          </Link>
        ))}
      </section>

      {/* Dedicated Quick Actions Row */}
      <section className="rc-quick-grid" aria-label="Quick Actions">
        {quickActions.map((qa) => (
          <Link key={qa.label} to={qa.to} className="rc-quick-tile">
            <span className="rc-quick-icon"><RIcon name={qa.icon} size={16} /></span>
            <span>{qa.label}</span>
          </Link>
        ))}
      </section>

      {/* Main Split: Visual Funnel + AI Hiring Assistant */}
      <div className="rc-grid-main">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <HiringFunnel funnel={overview?.funnel} basePath={basePath} />
          <RecentApplicationsList
            candidates={candidates}
            onUpdateStatus={handleUpdateCandidateStatus}
            onViewProfile={(c) => setInspectCandidate(c)}
            basePath={basePath}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <AiHiringAssistant
            basePath={basePath}
            onSelectCandidate={(id) => {
              const found = candidates.find(c => c.id === id)
              if (found) setInspectCandidate(found)
            }}
          />
          <UpcomingActivitiesCard
            activities={overview?.upcomingActivities || []}
            interviews={interviews}
            basePath={basePath}
          />
        </div>
      </div>

      {/* Job Performance Analytics */}
      <JobPerformanceCard
        jobPerformance={overview?.jobPerformance}
        jobs={jobs}
        basePath={basePath}
      />

      {/* 3 Unique 7CodeArena Intelligence Modules */}
      <UniqueModulesSection
        candidates={candidates}
        submissions={submissions}
        campusDrives={campusDrives}
        onInspectCandidate={(c) => setInspectCandidate(c)}
        basePath={basePath}
      />

      {/* Candidate Profile & Portfolio Intelligence Drawer/Modal */}
      <CandidateProfileModal
        candidate={inspectCandidate}
        submissions={submissions}
        profileFallback={profile}
        basePath={basePath}
        onClose={() => setInspectCandidate(null)}
        onUpdateStatus={handleUpdateCandidateStatus}
      />
    </div>
  )
}
