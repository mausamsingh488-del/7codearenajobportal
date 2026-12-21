import { useState, useEffect, useMemo } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { api } from '../utils/api.js'
import { RIcon } from '../components/recruiter/RecruiterIcons.jsx'
import { JobModal } from './Jobs.jsx'
import {
  CopilotThread,
  loadCopilotState,
  saveCopilotState,
  buildCopilotReply
} from '../components/seeker/AICopilotWidget.jsx'

export default function SmartMatches() {
  const { jobs = [], apps = [], saved = [], toggleSave, apply, profile } = useOutletContext() || {}
  const [overview, setOverview] = useState(null)
  const [recommendedList, setRecommendedList] = useState(null)
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [loadError, setLoadError] = useState('')
  const [actionMsg, setActionMsg] = useState('')
  const [selectedJob, setSelectedJob] = useState(null)
  const [modeFilter, setModeFilter] = useState('All')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 6
  const [copilotState, setCopilotState] = useState(() => loadCopilotState(profile))

  useEffect(() => {
    const onSync = (e) => {
      if (e.detail) setCopilotState(e.detail)
    }
    window.addEventListener('7ca-copilot-sync', onSync)
    return () => window.removeEventListener('7ca-copilot-sync', onSync)
  }, [])

  useEffect(() => {
    if (!api.getAuthToken?.()) {
      setLoading(false)
      return
    }
    Promise.allSettled([
      api.getSeekerOverview(),
      api.getRecommendedJobs()
    ]).then(([ovRes, recRes]) => {
      if (ovRes.status === 'fulfilled' && ovRes.value) setOverview(ovRes.value)
      if (recRes.status === 'fulfilled') {
        const list = Array.isArray(recRes.value) ? recRes.value : (recRes.value?.jobs || [])
        if (list.length) setRecommendedList(list)
      }
      if (ovRes.status === 'rejected' && recRes.status === 'rejected') {
        setLoadError('Could not load personalized rule-based matches.')
      } else {
        setLoadError('')
      }
    }).finally(() => setLoading(false))
  }, [])

  const updateAndSync = (updater) => {
    setCopilotState(prev => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      saveCopilotState(next)
      return next
    })
  }

  const handleSendPrompt = (text) => {
    const userMsg = { id: 'u-' + Date.now(), sender: 'user', type: 'text', text }
    const withUser = { ...copilotState, messages: [...copilotState.messages, userMsg] }
    const sourceJobs = overview?.recommendedJobs?.length ? overview.recommendedJobs : jobs
    const { reply, nextMock, filterKeywords, filterLabel } = buildCopilotReply(text, withUser, sourceJobs, profile)
    updateAndSync({
      ...withUser,
      mockInterview: nextMock,
      filterKeywords,
      filterLabel,
      messages: [...withUser.messages, reply]
    })
  }

  const handleAddSkill = (skill) => {
    updateAndSync(prev => ({
      ...prev,
      skills: prev.skills.includes(skill) ? prev.skills : [...prev.skills, skill],
      missingSkills: prev.missingSkills.filter(s => s !== skill),
      atsScore: Math.min(98, (prev.atsScore || 86) + 3)
    }))
  }

  const baseMatches = useMemo(() => {
    const source = recommendedList?.length
      ? recommendedList
      : overview?.recommendedJobs?.length
        ? overview.recommendedJobs
        : jobs.filter(j => j.status !== 'Closed').map(j => {
            const profileSkills = Array.isArray(profile?.skills) && profile.skills.length
              ? profile.skills
              : (copilotState.skills || [])
            const matchedSkills = (j.skills || []).filter(s => profileSkills.some(us => us.toLowerCase() === s.toLowerCase() || s.toLowerCase().includes(us.toLowerCase())))
            const missingSkills = (j.skills || []).filter(s => !matchedSkills.includes(s))
            return {
              ...j,
              matchScore: matchedSkills.length ? Math.min(98, 60 + matchedSkills.length * 12) : (j.match || 75),
              matchReason: matchedSkills.length
                ? `Matches your ${matchedSkills.slice(0, 3).join(', ')} skill(s)`
                : (j.why || `Matches ${(j.skills || []).slice(0, 2).join(' & ')} criteria`),
              matchedSkills,
              missingSkills
            }
          })

    let list = source.filter(j =>
      modeFilter === 'All' || (j.mode || '').toLowerCase() === modeFilter.toLowerCase()
    )

    if (copilotState.filterKeywords?.length > 0) {
      const kws = copilotState.filterKeywords.map(k => k.toLowerCase())
      const filtered = list.filter(j =>
        kws.some(kw =>
          (j.title || '').toLowerCase().includes(kw) ||
          (j.company || '').toLowerCase().includes(kw) ||
          (j.mode || '').toLowerCase().includes(kw) ||
          (j.type || '').toLowerCase().includes(kw) ||
          (j.skills || []).some(sk => sk.toLowerCase().includes(kw))
        )
      )
      if (filtered.length > 0) list = filtered
    }
    return list
  }, [recommendedList, overview, jobs, modeFilter, copilotState.filterKeywords, copilotState.skills, profile?.skills])

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="rc-welcome">
        <div>
          <span className="rc-welcome-eyebrow"><RIcon name="sparkles" size={12} /> Smart AI Copilot Split-View</span>
          <h1>Smart Job &amp; Internship Matches</h1>
          <p>
            Converse with 7CodeArena AI Copilot on the left — matching job cards filter and update live on the right.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {copilotState.filterLabel && (
            <button
              type="button"
              className="rc-btn sm accent"
              onClick={() => updateAndSync(prev => ({ ...prev, filterKeywords: [], filterLabel: '' }))}
            >
              AI Filter: {copilotState.filterLabel} ✕
            </button>
          )}
          {['All', 'Remote', 'Hybrid', 'On-site'].map(m => (
            <button
              key={m}
              type="button"
              className={`rc-btn sm ${modeFilter === m ? 'primary' : ''}`}
              onClick={() => { setModeFilter(m); setPage(1) }}
            >
              {m}
            </button>
          ))}
          <Link to="/profile" className="rc-btn sm">Update Skills</Link>
        </div>
      </div>

      {loadError && <div className="rc-badge bad" role="alert" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>{loadError}</div>}
      {actionMsg && <div className="rc-badge info" role="status" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>{actionMsg}</div>}

      {/* Split View: Left Interactive AI Copilot | Right Dynamic Job Matches */}
      <div className="rc-grid-main">
        {/* Left: AI Copilot Split Panel */}
        <section
          className="rc-card"
          style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', height: 610 }}
          aria-label="Smart Matches AI Copilot"
        >
          <div style={{ background: 'linear-gradient(135deg, #3B1835 0%, #58254F 100%)', color: '#FFFFFF', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 30, height: 30, borderRadius: 9, background: 'rgba(255,255,255,0.16)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 12 }}>7C</span>
              <div>
                <div style={{ fontWeight: 750, fontSize: 13.5 }}>7CodeArena AI Copilot</div>
                <div style={{ fontSize: 11, opacity: 0.8 }}>Synced with 7C AI Assistant</div>
              </div>
            </div>
            <span className="rc-badge ok" style={{ fontSize: 10.5 }}>Live Sync</span>
          </div>

          <div style={{ flex: 1, minHeight: 0 }}>
            <CopilotThread
              copilotState={copilotState}
              onSendPrompt={handleSendPrompt}
              apps={apps}
              onApplyJob={async (job) => {
                if (!apply) return
                try {
                  await apply(job, {})
                  setActionMsg(`Applied to ${job.title}!`)
                } catch (err) {
                  setActionMsg(err.message || 'Could not apply for job.')
                }
              }}
              onAddSkill={handleAddSkill}
            />
          </div>
        </section>

        {/* Right: Dynamic Filtered Job Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {loading && !jobs.length ? (
            <section className="rc-card"><p className="muted">Computing personalized job recommendations...</p></section>
          ) : baseMatches.length === 0 ? (
            <section className="rc-card" style={{ textAlign: 'center', padding: 36 }}>
              <p className="muted">No matching openings for this filter right now. Try switching to All or clearing the AI filter.</p>
            </section>
          ) : (
            <>
              <div className="rc-grid-2">
                {baseMatches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(j => {
                  const isSaved = saved.includes(j.id)
                const isApplied = apps.some(a => a.jobId === j.id)
                return (
                  <article key={j.id} className="rc-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="rc-cand-top">
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 15.5 }}>{j.title}</strong>
                            {j.verified && <span className="rc-badge info">Verified</span>}
                          </div>
                          <div style={{ fontSize: 12.5, color: '#667085', marginTop: 2 }}>
                            {j.company} · {j.loc} · {j.mode} · {j.type}
                          </div>
                        </div>
                        <span className="rc-badge ok">{j.matchScore || j.match || 88}% fit</span>
                      </div>

                      <div style={{ fontSize: 13.5, fontWeight: 750, color: '#3A0F34' }}>{j.pay}</div>
                      <div style={{ fontSize: 12, color: '#344054' }}>
                        <strong>Why this matches:</strong> {j.matchReason || j.why || 'Rule-based skill & mode alignment'}
                      </div>

                      <div className="rc-skill-row">
                        {(j.matchedSkills || j.skills || []).slice(0, 3).map(sk => (
                          <span key={sk} className="rc-badge ok">✓ {sk}</span>
                        ))}
                        {(j.missingSkills || []).slice(0, 2).map(sk => (
                          <span key={sk} className="rc-skill-chip">+ Learn {sk}</span>
                        ))}
                      </div>
                    </div>

                    <div className="rc-cand-actions" style={{ marginTop: 12 }}>
                      <button
                        type="button"
                        className={`rc-btn sm ${isApplied ? '' : 'primary'}`}
                        onClick={() => setSelectedJob(j)}
                      >
                        {isApplied ? '✓ Applied · View' : 'View & Apply'}
                      </button>
                      <button
                        type="button"
                        className={`rc-btn sm ${isSaved ? 'accent' : ''}`}
                        onClick={async () => {
                          if (!toggleSave) return
                          try {
                            await toggleSave(j.id)
                          } catch (err) {
                            setActionMsg(err.message || 'Sign in to save jobs.')
                          }
                        }}
                      >
                        {isSaved ? 'Saved' : 'Save Job'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
            {Math.ceil(baseMatches.length / PAGE_SIZE) > 1 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, fontSize: 12 }}>
                <span className="muted">Page {page} of {Math.ceil(baseMatches.length / PAGE_SIZE)}</span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="rc-btn sm" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</button>
                  <button type="button" className="rc-btn sm" disabled={page >= Math.ceil(baseMatches.length / PAGE_SIZE)} onClick={() => setPage(p => Math.min(Math.ceil(baseMatches.length / PAGE_SIZE), p + 1))}>Next</button>
                </div>
              </div>
            )}
            </>
          )}
        </div>
      </div>

      {selectedJob && <JobModal job={selectedJob} onClose={() => setSelectedJob(null)} />}
    </div>
  )
}
