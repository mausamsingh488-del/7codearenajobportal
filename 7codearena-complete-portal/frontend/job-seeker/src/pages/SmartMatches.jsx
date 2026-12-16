import { useState, useEffect } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { api } from '../api.js'
import { RIcon } from '../components/recruiter/RecruiterIcons.jsx'
import { JobModal } from './Jobs.jsx'

export default function SmartMatches() {
  const { saved = [], toggleSave } = useOutletContext() || {}
  const [overview, setOverview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [selectedJob, setSelectedJob] = useState(null)
  const [modeFilter, setModeFilter] = useState('All')

  useEffect(() => {
    api.getSeekerOverview()
      .then(data => {
        if (data) setOverview(data)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const matches = (overview?.recommendedJobs || []).filter(j =>
    modeFilter === 'All' || (j.mode || '').toLowerCase() === modeFilter.toLowerCase()
  )

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="rc-welcome">
        <div>
          <span className="rc-welcome-eyebrow"><RIcon name="sparkles" size={12} /> Personalized Job Engine</span>
          <h1>Smart Job &amp; Internship Recommendations</h1>
          <p>
            Matched against your profile skills ({(overview?.profileSummary?.skills || []).join(', ') || 'Update profile'}) and preferred locations.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {['All', 'Remote', 'Hybrid', 'On-site'].map(m => (
            <button
              key={m}
              type="button"
              className={`rc-btn sm ${modeFilter === m ? 'primary' : ''}`}
              onClick={() => setModeFilter(m)}
            >
              {m}
            </button>
          ))}
          <Link to="/profile" className="rc-btn sm accent">Update Skills</Link>
        </div>
      </div>

      {loading ? (
        <section className="rc-card"><p className="muted">Computing personalized job recommendations...</p></section>
      ) : matches.length === 0 ? (
        <section className="rc-card" style={{ textAlign: 'center', padding: 36 }}>
          <p className="muted">No matching openings for this work mode right now. Try switching to All or updating your skills.</p>
        </section>
      ) : (
        <div className="rc-grid-2">
          {matches.map(j => {
            const isSaved = saved.includes(j.id)
            return (
              <article key={j.id} className="rc-card">
                <div className="rc-cand-top">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16 }}>{j.title}</strong>
                      {j.verified && <span className="rc-badge info">Verified</span>}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#667085', marginTop: 2 }}>
                      {j.company} · {j.loc} · {j.mode} · {j.type}
                    </div>
                  </div>
                  <span className="rc-badge ok">{j.matchScore}% Match</span>
                </div>

                <div style={{ fontSize: 14, fontWeight: 750, color: '#3A0F34' }}>{j.pay}</div>
                <div style={{ fontSize: 12.5, color: '#344054' }}>{j.matchReason}</div>

                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#667085', marginBottom: 6 }}>Matched &amp; Required Skills</div>
                  <div className="rc-skill-row">
                    {(j.matchedSkills || []).map(sk => (
                      <span key={sk} className="rc-badge ok">✓ {sk}</span>
                    ))}
                    {(j.missingSkills || []).map(sk => (
                      <span key={sk} className="rc-skill-chip">+ Learn {sk}</span>
                    ))}
                  </div>
                </div>

                <div className="rc-cand-actions">
                  <button type="button" className="rc-btn sm primary" onClick={() => setSelectedJob(j)}>
                    View &amp; Apply
                  </button>
                  <button
                    type="button"
                    className={`rc-btn sm ${isSaved ? 'accent' : ''}`}
                    onClick={() => toggleSave && toggleSave(j.id)}
                  >
                    {isSaved ? 'Saved' : 'Save Job'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {selectedJob && <JobModal job={selectedJob} onClose={() => setSelectedJob(null)} />}
    </div>
  )
}
