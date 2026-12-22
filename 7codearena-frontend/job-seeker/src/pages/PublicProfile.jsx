import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api } from '../utils/api.js'
import { FEATURE_FLAGS } from '../config/featureFlags.js'
import { RIcon } from '../components/recruiter/RecruiterIcons.jsx'

export default function PublicProfile() {
  const { slug = 'aarav-mehta' } = useParams()
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    setLoading(true)
    api.getPublicProfile(slug)
      .then(res => {
        setData(res)
        setError('')
      })
      .catch(err => setError(err.message || 'Public profile not found.'))
      .finally(() => setLoading(false))
  }, [slug])

  const copyUrl = () => {
    navigator.clipboard?.writeText(window.location.href)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  if (loading) {
    return <section className="rc-card"><p className="muted">Loading developer portfolio...</p></section>
  }

  if (error || !data) {
    return (
      <section className="rc-card" style={{ textAlign: 'center', padding: 36 }}>
        <h2>Portfolio Unavailable</h2>
        <p className="muted">{error || 'Profile could not be located.'}</p>
        <Link to="/profile" className="rc-btn sm primary" style={{ alignSelf: 'center' }}>Go to My Profile</Link>
      </section>
    )
  }

  if (data.private) {
    return (
      <section className="rc-card" style={{ textAlign: 'center', padding: 42 }}>
        <h2>🔒 Private Developer Profile</h2>
        <p className="muted">{data.message}</p>
        <Link to="/profile" className="rc-btn sm" style={{ alignSelf: 'center' }}>Manage Privacy in Profile</Link>
      </section>
    )
  }

  const initials = (data.name || 'Dev').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section className="rc-welcome">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div className="rc-avatar" style={{ width: 58, height: 58, fontSize: 19 }}>{initials}</div>
          <div>
            <span className="rc-welcome-eyebrow">7CodeArena Verified Developer Portfolio · /u/{data.publicSlug}</span>
            <h1>{data.name}</h1>
            <p>{data.headline} · {data.city} {data.education?.college ? `· ${data.education.college} (${data.education.degree})` : ''}</p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="rc-btn sm accent" onClick={copyUrl}>
            {copied ? '✓ Portfolio Link Copied' : 'Share Portfolio URL'}
          </button>
          {FEATURE_FLAGS.SHOW_RESUME_STUDIO && (
            <Link to="/resume-studio" className="rc-btn sm primary">Open Resume Studio</Link>
          )}
        </div>
      </section>

      <div className="rc-grid-main">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {data.about && (
            <section className="rc-card">
              <h2 className="rc-card-title">About</h2>
              <p style={{ fontSize: 13.5, color: '#344054', margin: 0 }}>{data.about}</p>
            </section>
          )}

          <section className="rc-card">
            <h2 className="rc-card-title">Projects &amp; Live Demos</h2>
            {(data.projects || []).length === 0 ? (
              <p className="muted">No projects added yet.</p>
            ) : (
              <div className="rc-cand-list">
                {data.projects.map((p, idx) => (
                  <article key={idx} className="rc-cand-card">
                    <div className="rc-cand-top">
                      <strong>{p.name}</strong>
                      <span className="rc-badge primary">{p.tech}</span>
                    </div>
                    <p style={{ fontSize: 12.5, color: '#475467', margin: 0 }}>{p.description}</p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {p.github && <a href={p.github} target="_blank" rel="noreferrer" className="rc-btn sm"><RIcon name="code" size={13} /> GitHub</a>}
                      {p.demo && <a href={p.demo} target="_blank" rel="noreferrer" className="rc-btn sm accent">Live Demo</a>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="rc-card">
            <h2 className="rc-card-title">Experience</h2>
            {(data.experience || []).length === 0 ? (
              <p className="muted">No work experience recorded yet.</p>
            ) : (
              <div className="rc-cand-list">
                {data.experience.map((ex, i) => (
                  <div key={i} className="rc-cand-card">
                    <div className="rc-cand-top">
                      <strong>{ex.title} · {ex.company}</strong>
                      <span className="rc-badge info">{ex.type}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#667085' }}>{ex.startDate} – {ex.endDate || 'Present'}</div>
                    <p style={{ fontSize: 12.5, margin: 0 }}>{ex.responsibilities}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <section className="rc-card">
            <h2 className="rc-card-title">Technical Skills</h2>
            <div className="rc-skill-row">
              {(data.skills || []).map(sk => <span key={sk} className="rc-skill-chip">{sk}</span>)}
            </div>
          </section>

          <section className="rc-card">
            <h2 className="rc-card-title">Developer Links</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {data.links?.github && <a href={data.links.github} target="_blank" rel="noreferrer" className="rc-btn sm">GitHub Profile</a>}
              {data.links?.linkedin && <a href={data.links.linkedin} target="_blank" rel="noreferrer" className="rc-btn sm">LinkedIn</a>}
              {data.links?.portfolio && <a href={data.links.portfolio} target="_blank" rel="noreferrer" className="rc-btn sm">Personal Portfolio</a>}
              {data.links?.codingProfile && <a href={data.links.codingProfile} target="_blank" rel="noreferrer" className="rc-btn sm">Coding Profile</a>}
            </div>
          </section>

          <section className="rc-card">
            <h2 className="rc-card-title">Verified Assessments</h2>
            {(data.verifiedAssessments || []).length === 0 ? (
              <p className="muted">No evaluated assessments yet.</p>
            ) : (
              data.verifiedAssessments.map(s => (
                <div key={s.id} className="rc-activity-item">
                  <div style={{ flex: 1 }}>
                    <strong style={{ fontSize: 13 }}>{s.testTitle}</strong>
                    <div style={{ fontSize: 11.5, color: '#667085' }}>{s.submittedAt || s.date}</div>
                  </div>
                  <span className="rc-badge ok">{s.score}/{s.maxScore || 100}</span>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
