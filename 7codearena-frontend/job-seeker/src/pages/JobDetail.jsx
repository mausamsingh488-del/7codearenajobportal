import { useState, useEffect, useMemo } from 'react'
import { Link, useOutletContext, useParams, useNavigate } from 'react-router-dom'
import { Card, PageHead, Btn, Status, Empty } from '../components/UI.jsx'
import { JobModal } from './Jobs.jsx'
import { api, getAuthToken } from '../utils/api.js'

function slugifyCompany(name = '') {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export default function JobDetail() {
  const { jobId } = useParams()
  const navigate = useNavigate()
  const { jobs = [], apps = [], saved = [], toggleSave } = useOutletContext() || {}
  const ctxJob = useMemo(
    () => (jobs || []).find((j) => String(j.id) === String(jobId) || String(j._id) === String(jobId)) || null,
    [jobs, jobId]
  )

  const [job, setJob] = useState(ctxJob)
  const [loading, setLoading] = useState(!ctxJob)
  const [error, setError] = useState('')
  const [expiredState, setExpiredState] = useState(null)
  const [similarJobs, setSimilarJobs] = useState([])
  const [companyInfo, setCompanyInfo] = useState(null)
  const [serverApplied, setServerApplied] = useState(false)
  const [applyModalOpen, setApplyModalOpen] = useState(false)
  const [actionNotice, setActionNotice] = useState('')

  const loadDetail = async () => {
    setError('')
    setExpiredState(null)
    if (!ctxJob) setLoading(true)
    try {
      const liveJob = await api.getJob(jobId)
      setJob(liveJob)
      setLoading(false)
      const compSlug = liveJob.companySlug || slugifyCompany(liveJob.company)
      const [simRes, compRes] = await Promise.allSettled([
        api.getSimilarJobs(jobId),
        compSlug ? api.getCompanyBySlug(compSlug) : Promise.resolve(null)
      ])
      if (simRes.status === 'fulfilled') {
        const list = Array.isArray(simRes.value) ? simRes.value : (simRes.value?.jobs || [])
        setSimilarJobs(list)
      }
      if (compRes.status === 'fulfilled' && compRes.value?.company) {
        setCompanyInfo(compRes.value.company)
      }
      if (getAuthToken()) {
        api.checkJobApplication(liveJob.id || jobId)
          .then((res) => { if (res?.applied) setServerApplied(true) })
          .catch(() => {})
      }
    } catch (err) {
      setLoading(false)
      if (err?.status === 410 || err?.data?.details?.expired || err?.data?.details?.unavailable) {
        setExpiredState(err.data?.details || { expired: true, status: 'Expired', job: ctxJob })
        if (err.data?.details?.job) setJob(err.data.details.job)
      } else if (!ctxJob) {
        setError(err.message || 'Job opportunity could not be loaded.')
      }
    }
  }

  useEffect(() => {
    loadDetail()
  }, [jobId])

  const effectiveJob = job || ctxJob
  const numericOrRawId = effectiveJob?.id ?? jobId
  const isApplied = serverApplied || apps.some((a) => String(a.jobId) === String(numericOrRawId))
  const isSaved = saved.some((sid) => String(sid) === String(numericOrRawId))
  const effectiveStatus = expiredState?.status || effectiveJob?.effectiveStatus || effectiveJob?.status || 'Active'
  const isExpired = Boolean(expiredState?.expired || effectiveStatus === 'Expired')
  const isUnavailable = Boolean(expiredState?.unavailable || !['Active', 'Open'].includes(effectiveStatus))
  const isLoggedIn = Boolean(getAuthToken())
  const companySlug = effectiveJob?.companySlug || slugifyCompany(effectiveJob?.company || '')

  const handleSave = async () => {
    setActionNotice('')
    if (!isLoggedIn) {
      setActionNotice('Please sign in to save this job to your bookmarks.')
      return
    }
    try {
      await toggleSave(effectiveJob.id)
      setActionNotice(isSaved ? 'Removed from Saved Jobs.' : 'Saved to your bookmarked jobs.')
    } catch (err) {
      setActionNotice(err.message || 'Could not update bookmark.')
    }
  }

  const handleApplyClick = () => {
    setActionNotice('')
    if (!isLoggedIn) {
      setActionNotice('Sign in or create a candidate account using the top-right Sign In button to apply.')
      return
    }
    setApplyModalOpen(true)
  }

  const handleShare = () => {
    const shareUrl = typeof window !== 'undefined' ? window.location.href : `/jobs/${jobId}`
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl)
      setActionNotice('Shareable job link copied to clipboard!')
    } else {
      setActionNotice(`Share link: ${shareUrl}`)
    }
  }

  if (loading && !effectiveJob) {
    return (
      <div className="rc-animate-in">
        <Card><p className="muted" role="status">Loading job details...</p></Card>
      </div>
    )
  }

  if (error && !effectiveJob) {
    return (
      <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <PageHead title="Job Details" sub="Explore verified jobs and internships on 7CodeArena">
          <Btn onClick={() => navigate('/jobs')}>← Back to Find Jobs</Btn>
        </PageHead>
        <Card>
          <div className="rc-badge bad" role="alert" style={{ marginBottom: 12 }}>{error}</div>
          <div className="row wrap" style={{ gap: 8 }}>
            <Btn v="primary" onClick={loadDetail}>Retry</Btn>
            <Link to="/jobs" className="btn">Browse Live Jobs</Link>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead
        title={effectiveJob?.title || 'Job Opportunity'}
        sub={`${effectiveJob?.company || 'Verified Employer'} · ${effectiveJob?.loc || effectiveJob?.location || 'Remote'} · ${effectiveJob?.mode || effectiveJob?.workMode || 'Remote'}`}
      >
        <Link to="/jobs" className="btn">← Back to Jobs</Link>
        <Btn onClick={handleShare}>Share Link</Btn>
      </PageHead>

      {(isExpired || isUnavailable) && (
        <div role="alert" style={{ padding: '12px 16px', borderRadius: 12, background: '#FEF3F2', border: '1px solid #FECDCA', color: '#B42318', fontSize: 13.5 }}>
          <strong>{isExpired ? 'This job posting has expired' : `This job is ${effectiveStatus}`}</strong> — Applications are currently closed, though existing applications remain visible in My Applications.
        </div>
      )}

      {actionNotice && <div className="toast" role="status">{actionNotice}</div>}

      <div className="rc-grid-main">
        {/* Main Job Detail Card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card>
            <div className="row between wrap" style={{ gap: 10, marginBottom: 14 }}>
              <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                <Status s={effectiveStatus} />
                {effectiveJob?.verified && <span className="rc-badge ok">✓ Verified Employer</span>}
                {(effectiveJob?.matchScore || effectiveJob?.match) && (
                  <span className="rc-badge info">{effectiveJob.matchScore || effectiveJob.match}% Match</span>
                )}
              </div>
              <span className="muted" style={{ fontSize: 12.5 }}>
                Deadline: {effectiveJob?.deadline || 'Open until filled'} · Views: {effectiveJob?.views || 0} · Applicants: {effectiveJob?.apps || 0}
              </span>
            </div>

            <div className="grid4" style={{ marginBottom: 16 }}>
              <div style={{ padding: 12, borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>Compensation</div>
                <strong style={{ color: '#3A0F34', fontSize: 15 }}>{effectiveJob?.pay || 'Best in Industry'}</strong>
              </div>
              <div style={{ padding: 12, borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>Employment Type</div>
                <strong style={{ fontSize: 14 }}>{effectiveJob?.type || effectiveJob?.employmentType || 'Full-time'}</strong>
              </div>
              <div style={{ padding: 12, borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>Experience</div>
                <strong style={{ fontSize: 14 }}>{effectiveJob?.exp || effectiveJob?.expLevel || 'Fresher'}</strong>
              </div>
              <div style={{ padding: 12, borderRadius: 10, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>Work Mode</div>
                <strong style={{ fontSize: 14 }}>{effectiveJob?.mode || effectiveJob?.workMode || 'Remote'}</strong>
              </div>
            </div>

            <div className="stack" style={{ gap: 14 }}>
              <div>
                <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>About the Role</h3>
                <p style={{ margin: 0, lineHeight: 1.6, color: '#334155', fontSize: 14 }}>
                  {effectiveJob?.desc || effectiveJob?.description || 'Role summary will be discussed during screening with the hiring team.'}
                </p>
              </div>

              {Array.isArray(effectiveJob?.responsibilities) && effectiveJob.responsibilities.length > 0 && (
                <div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>Key Responsibilities</h3>
                  <ul style={{ margin: 0, paddingLeft: 18, color: '#475569', fontSize: 13.5 }}>
                    {effectiveJob.responsibilities.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              )}

              {Array.isArray(effectiveJob?.requirements) && effectiveJob.requirements.length > 0 && (
                <div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>Requirements &amp; Eligibility</h3>
                  <ul style={{ margin: 0, paddingLeft: 18, color: '#475569', fontSize: 13.5 }}>
                    {effectiveJob.requirements.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              )}

              <div>
                <h3 style={{ margin: '0 0 8px', fontSize: 15 }}>Required Skills</h3>
                <div className="row wrap" style={{ gap: 6 }}>
                  {(effectiveJob?.skills || []).map((sk) => (
                    <span key={sk} className="rc-skill-chip">{sk}</span>
                  ))}
                </div>
              </div>

              {effectiveJob?.elig && (
                <div style={{ padding: 10, borderRadius: 8, background: '#F6F8FA', fontSize: 13, color: '#334155' }}>
                  <strong>Academic Eligibility:</strong> {effectiveJob.elig}
                </div>
              )}
            </div>

            <div className="row between wrap" style={{ gap: 10, marginTop: 18, paddingTop: 14, borderTop: '1px solid #EAEEF2' }}>
              <div className="row wrap" style={{ gap: 8 }}>
                <Btn onClick={handleSave} aria-pressed={isSaved}>
                  {isSaved ? '✓ Saved Job' : 'Save Job'}
                </Btn>
                {companySlug && (
                  <Link to={`/companies/${companySlug}`} className="btn">
                    Company Profile
                  </Link>
                )}
              </div>

              <Btn
                v="primary"
                disabled={isApplied || isExpired || isUnavailable}
                onClick={handleApplyClick}
              >
                {isApplied
                  ? '✓ Already Applied'
                  : isExpired
                    ? 'Job Expired'
                    : isUnavailable
                      ? `Status: ${effectiveStatus}`
                      : !isLoggedIn
                        ? 'Sign in to Apply'
                        : 'Apply Now'}
              </Btn>
            </div>
          </Card>

          {/* Similar Jobs */}
          <Card title={`Similar Opportunities (${similarJobs.length})`}>
            {similarJobs.length === 0 ? (
              <Empty>No similar public roles available right now. <Link to="/jobs">Explore all jobs</Link></Empty>
            ) : (
              <div className="grid2">
                {similarJobs.map((sim) => (
                  <article key={sim.id} style={{ padding: 12, borderRadius: 10, border: '1px solid #E4E7EC', display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="row between items-center" style={{ gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>{sim.title}</strong>
                      <span className="rc-badge info">{sim.pay}</span>
                    </div>
                    <div className="muted" style={{ fontSize: 12.5 }}>
                      {sim.company} · {sim.loc || sim.location} · {sim.mode || sim.workMode}
                    </div>
                    <div className="row wrap" style={{ gap: 4 }}>
                      {(sim.skills || []).slice(0, 3).map((sk) => (
                        <span key={sk} className="rc-skill-chip">{sk}</span>
                      ))}
                    </div>
                    <div style={{ marginTop: 4 }}>
                      <Link to={`/jobs/${sim.id}`} className="rc-btn sm">View Role →</Link>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Company Sidebar Info */}
        <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card title="About the Company">
            <div className="stack" style={{ gap: 10 }}>
              <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                <strong style={{ fontSize: 16 }}>{companyInfo?.name || effectiveJob?.company}</strong>
                {(companyInfo?.verified || effectiveJob?.verified) && (
                  <span className="rc-badge ok">Verified</span>
                )}
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>
                {companyInfo?.industry || effectiveJob?.industry || 'Technology & Engineering'}
                {companyInfo?.office ? ` · HQ: ${companyInfo.office}` : ''}
                {companyInfo?.size ? ` · ${companyInfo.size}` : ''}
              </p>
              <p style={{ margin: 0, fontSize: 13, color: '#334155', lineHeight: 1.55 }}>
                {companyInfo?.about || effectiveJob?.companyDescription || 'Hiring verified engineering talent through 7CodeArena.'}
              </p>
              {companyInfo?.avgRating && (
                <div style={{ fontSize: 13 }}>
                  <span className="sk-stars">★ {companyInfo.avgRating}/5</span>{' '}
                  <span className="muted">({companyInfo.reviewsCount} candidate reviews)</span>
                </div>
              )}
              {companySlug && (
                <Link to={`/companies/${companySlug}`} className="rc-btn primary sm" style={{ textAlign: 'center' }}>
                  View Company Jobs &amp; Reviews
                </Link>
              )}
            </div>
          </Card>
        </aside>
      </div>

      {applyModalOpen && effectiveJob && (
        <JobModal job={effectiveJob} onClose={() => setApplyModalOpen(false)} />
      )}
    </div>
  )
}
