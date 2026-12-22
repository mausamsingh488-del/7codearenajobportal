import { Link } from 'react-router-dom'
import { Status } from '../UI.jsx'

function slugifyCompany(name = '') {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function computeLoggedInMatchReason(job, profile) {
  if (!job) return null
  if (job.why || job.matchReason) {
    return {
      score: Number(job.matchScore || job.match || 0) || null,
      reason: job.why || job.matchReason
    }
  }
  const userSkills = Array.isArray(profile?.skills) ? profile.skills.filter(Boolean) : []
  const jobSkills = Array.isArray(job.skills) ? job.skills.filter(Boolean) : []
  if (userSkills.length === 0 || jobSkills.length === 0) {
    const score = Number(job.matchScore || job.match || 0) || null
    return score ? { score, reason: 'Aligned with your profile preferences and role category.' } : null
  }
  const matched = jobSkills.filter((sk) =>
    userSkills.some((u) => {
      const a = String(u).toLowerCase()
      const b = String(sk).toLowerCase()
      return a === b || a.includes(b) || b.includes(a)
    })
  )
  const pct = Math.min(98, Math.max(45, Math.round((matched.length / jobSkills.length) * 100)))
  const reason = matched.length > 0
    ? `Matches your profile skills: ${matched.slice(0, 4).join(', ')}`
    : `Matches role category (${job.category || job.type || 'Tech'})`
  return { score: Number(job.matchScore || job.match || pct), reason }
}

/**
 * Right-hand sticky job detail panel on desktop (>= 1024px) and full-screen sheet on mobile (< 1024px).
 */
export default function JobDetailPanel({
  job,
  loadingList = false,
  loadingDetail = false,
  expiredNoticeJob = null,
  similarJobs = [],
  onSelectSimilar,
  onApply,
  onToggleSave,
  onShare,
  isApplied = false,
  isSaved = false,
  isLoggedIn = false,
  profile = null,
  mobileOpen = false,
  onMobileBack
}) {
  if (loadingList && !job && !expiredNoticeJob) {
    return (
      <aside className="jobs-detail-pane" aria-label="Loading job details" role="status">
        <div className="detail-skeleton-wrap">
          <div className="skeleton-line lg" style={{ width: '68%' }} />
          <div className="skeleton-line md" style={{ width: '44%' }} />
          <div className="skeleton-actions-row">
            <div className="skeleton-pill" style={{ width: 130, height: 38 }} />
            <div className="skeleton-pill" style={{ width: 42, height: 38 }} />
            <div className="skeleton-pill" style={{ width: 42, height: 38 }} />
          </div>
          <div className="skeleton-grid">
            <div className="skeleton-box" />
            <div className="skeleton-box" />
            <div className="skeleton-box" />
            <div className="skeleton-box" />
          </div>
          <div className="skeleton-line md" style={{ width: '92%' }} />
          <div className="skeleton-line md" style={{ width: '85%' }} />
          <div className="skeleton-line md" style={{ width: '74%' }} />
        </div>
      </aside>
    )
  }

  const active = expiredNoticeJob || job
  if (!active) {
    return (
      <aside className="jobs-detail-pane empty-pane" aria-label="Selected Job Details">
        <div className="detail-empty-box">
          <h3>Select a job to view full details</h3>
          <p className="muted">
            Choose any role from the list on the left to inspect compensation, skills, eligibility, and apply options.
          </p>
        </div>
      </aside>
    )
  }

  const effectiveStatus = expiredNoticeJob?.status || active.effectiveStatus || active.status || 'Active'
  const isExpired = Boolean(expiredNoticeJob || effectiveStatus === 'Expired')
  const isClosed = !isExpired && ['Closed', 'Paused', 'Rejected', 'Draft'].includes(effectiveStatus)
  const isDisabledApply = isExpired || isClosed || isApplied
  const companySlug = active.companySlug || slugifyCompany(active.company || '')
  const matchInfo = isLoggedIn ? computeLoggedInMatchReason(active, profile) : null

  const applyButtonLabel = isApplied
    ? 'Applied ✓'
    : isExpired
      ? 'Job Expired'
      : isClosed
        ? effectiveStatus
        : !isLoggedIn
          ? 'Sign in to apply'
          : 'Apply Now'

  const renderPrimaryActions = (compact = false) => (
    <div className={`detail-actions-row ${compact ? 'is-sticky-bottom' : ''}`}>
      <button
        type="button"
        className="rc-btn primary detail-apply-btn"
        disabled={isDisabledApply}
        onClick={() => onApply(active, 'apply')}
      >
        {applyButtonLabel}
      </button>

      {!isDisabledApply && isLoggedIn && active.easyApply && (
        <button
          type="button"
          className="rc-btn accent detail-quick-btn"
          onClick={() => onApply(active, 'quick')}
        >
          ⚡ Quick Apply
        </button>
      )}

      <button
        type="button"
        className={`detail-icon-btn ${isSaved ? 'saved' : ''}`}
        aria-pressed={isSaved}
        aria-label={isSaved ? 'Remove from Saved Jobs' : 'Save Job'}
        title={isSaved ? 'Saved' : 'Save Job'}
        onClick={() => onToggleSave(active)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill={isSaved ? '#3A0F34' : 'none'} stroke="currentColor" strokeWidth="2">
          <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
        </svg>
      </button>

      {!compact && (
        <button
          type="button"
          className="detail-icon-btn"
          aria-label="Share Job"
          title="Share shareable job link"
          onClick={() => onShare(active)}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
        </button>
      )}
    </div>
  )

  return (
    <aside
      className={`jobs-detail-pane ${mobileOpen ? 'mobile-detail-open' : ''}`}
      aria-label={`Selected job details: ${active.title || 'Job Opportunity'}`}
      tabIndex={-1}
    >
      {/* Mobile-only sticky back header */}
      <div className="mobile-detail-topbar">
        <button
          type="button"
          className="mobile-back-btn"
          onClick={onMobileBack}
          aria-label="Back to job list"
        >
          ← Back to jobs
        </button>
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className="detail-icon-btn sm"
            aria-label="Share Job"
            onClick={() => onShare(active)}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="18" cy="5" r="3" />
              <circle cx="6" cy="12" r="3" />
              <circle cx="18" cy="19" r="3" />
              <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
              <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
            </svg>
          </button>
        </div>
      </div>

      {/* Panel Sticky Header */}
      <div className="detail-panel-header">
        <div className="detail-title-bar">
          <div>
            <h2 className="detail-job-title">{active.title}</h2>
            <div className="detail-company-line">
              {companySlug ? (
                <Link to={`/companies/${companySlug}`} className="detail-company-link">
                  {active.company}
                </Link>
              ) : (
                <strong>{active.company}</strong>
              )}
              {active.verified && (
                <span className="verified-check" title="7CodeArena Verified Employer">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="#0284c7">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                  </svg>
                  <span>Verified</span>
                </span>
              )}
              <Status s={effectiveStatus} />
            </div>
            <p className="detail-location-line">
              {active.loc || active.location || 'Remote'}
              {active.state ? `, ${active.state}` : ''}
              {' · '}
              {active.mode || active.workMode || 'Remote'}
              {active.posted ? ` · ${active.posted}` : ''}
            </p>
          </div>
          {active.id && (
            <Link to={`/jobs/${active.id}`} className="detail-fullpage-link" title="Open dedicated job page">
              Full page ↗
            </Link>
          )}
        </div>

        {(isExpired || isClosed) && (
          <div className="detail-expired-banner" role="alert">
            <strong>{isExpired ? 'Job Posting Expired' : `Posting Status: ${effectiveStatus}`}</strong>
            <span>
              {active.expiryDate ? ` Closed on ${String(active.expiryDate).slice(0, 10)}. ` : ' '}
              New applications are disabled. Existing applications remain visible in My Applications.
            </span>
          </div>
        )}

        {matchInfo && (
          <div className="detail-match-callout">
            {matchInfo.score && <span className="match-tag">{matchInfo.score}% Match</span>}
            <span><strong>Why this matches:</strong> {matchInfo.reason}</span>
          </div>
        )}

        {renderPrimaryActions(false)}
      </div>

      {/* Independent Scrollable Body */}
      <div className="detail-panel-body">
        {loadingDetail && (
          <div className="muted" style={{ fontSize: 12, marginBottom: 8 }} role="status">
            Refreshing live job details...
          </div>
        )}

        {/* Key Facts 6-Tile Grid */}
        <section className="detail-section" aria-label="Key Job Facts">
          <div className="detail-facts-grid">
            <div className="fact-tile">
              <span className="fact-label">Salary / Stipend</span>
              <strong className="fact-value highlight">{active.pay || 'Best in Industry'}</strong>
            </div>
            <div className="fact-tile">
              <span className="fact-label">Job Type</span>
              <strong className="fact-value">{active.type || active.employmentType || 'Full-time'}</strong>
            </div>
            <div className="fact-tile">
              <span className="fact-label">Experience</span>
              <strong className="fact-value">{active.exp || active.expLevel || 'Fresher/Entry'}</strong>
            </div>
            <div className="fact-tile">
              <span className="fact-label">Deadline</span>
              <strong className="fact-value">{active.deadline || 'Open until filled'}</strong>
            </div>
            <div className="fact-tile">
              <span className="fact-label">Openings</span>
              <strong className="fact-value">{active.openings || 1} {Number(active.openings || 1) === 1 ? 'Vacancy' : 'Vacancies'}</strong>
            </div>
            <div className="fact-tile">
              <span className="fact-label">Applicants</span>
              <strong className="fact-value">{active.apps ?? 0} applied</strong>
            </div>
          </div>
        </section>

        {/* Job Details With Icons */}
        <section className="detail-section">
          <h3 className="detail-section-title">Job details</h3>
          <div className="detail-icon-list">
            <div className="detail-icon-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="2" y="4" width="20" height="16" rx="2" />
                <line x1="12" y1="8" x2="12" y2="16" />
                <path d="M9 10h5a1 1 0 0 1 1 1v1a1 1 0 0 1-1 1H9" />
              </svg>
              <div>
                <span className="item-kicker">Pay</span>
                <span className="item-val">{active.pay || 'Best in Industry'}</span>
              </div>
            </div>

            <div className="detail-icon-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect width="20" height="14" x="2" y="7" rx="2" />
                <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
              </svg>
              <div>
                <span className="item-kicker">Job type</span>
                <span className="item-val">{active.type || active.employmentType || 'Full-time'}</span>
              </div>
            </div>

            <div className="detail-icon-item">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <div>
                <span className="item-kicker">Location</span>
                <span className="item-val">
                  {active.loc || active.location || 'Remote'} · {active.mode || active.workMode || 'Remote'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* About the Role */}
        <section className="detail-section">
          <h3 className="detail-section-title">About the role</h3>
          <p className="detail-prose">
            {active.description || active.desc || 'Join our engineering and product team to build reliable, scalable solutions with modern best practices.'}
          </p>
        </section>

        {/* Responsibilities & Requirements if present */}
        {Array.isArray(active.responsibilities) && active.responsibilities.length > 0 && (
          <section className="detail-section">
            <h3 className="detail-section-title">Responsibilities</h3>
            <ul className="detail-bullets">
              {active.responsibilities.map((item, idx) => <li key={idx}>{item}</li>)}
            </ul>
          </section>
        )}

        {Array.isArray(active.requirements) && active.requirements.length > 0 && (
          <section className="detail-section">
            <h3 className="detail-section-title">Requirements</h3>
            <ul className="detail-bullets">
              {active.requirements.map((item, idx) => <li key={idx}>{item}</li>)}
            </ul>
          </section>
        )}

        {/* Key Skills */}
        {Array.isArray(active.skills) && active.skills.length > 0 && (
          <section className="detail-section">
            <h3 className="detail-section-title">Key skills</h3>
            <div className="skills-badge-list">
              {active.skills.map((sk) => (
                <span className="skill-pill" key={sk}>{sk}</span>
              ))}
            </div>
          </section>
        )}

        {/* Eligibility */}
        <section className="detail-section">
          <h3 className="detail-section-title">Eligibility</h3>
          <p className="detail-prose" style={{ margin: 0 }}>
            {active.elig || `Minimum CGPA ${active.cgpa || '7.0'} · Backlogs: ${active.backlogs || '0'} max`}
          </p>
        </section>

        {/* Safety Note */}
        <div className="info-callout" role="note">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
          <span style={{ fontSize: 12 }}>
            7CodeArena verifies employers. Never pay recruiters or share sensitive bank details for job offers or interviews.
          </span>
        </div>

        {/* Similar Jobs */}
        {similarJobs.length > 0 && (
          <section className="detail-section">
            <h3 className="detail-section-title">Similar jobs</h3>
            <div className="similar-jobs-stack">
              {similarJobs.slice(0, 4).map((sim) => (
                <button
                  key={sim.id || sim._id}
                  type="button"
                  className="similar-job-item"
                  onClick={() => onSelectSimilar && onSelectSimilar(sim)}
                >
                  <div className="similar-job-top">
                    <strong>{sim.title}</strong>
                    <span className="pay-tag">{sim.pay}</span>
                  </div>
                  <div className="similar-job-sub">
                    {sim.company} · {sim.loc || sim.location || 'Remote'} · {sim.mode || sim.workMode || 'Remote'}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* Mobile-only Sticky Bottom Apply / Save Bar */}
      <div className="mobile-detail-bottombar">
        {renderPrimaryActions(true)}
      </div>
    </aside>
  )
}
