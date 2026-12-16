import { Link } from 'react-router-dom'
import { RIcon } from './RecruiterIcons.jsx'

export default function UniqueModulesSection({
  candidates = [],
  submissions = [],
  campusDrives = [],
  onInspectCandidate,
  basePath = '/recruiter'
}) {
  const subsByCand = new Map()
  submissions.forEach(s => {
    if (s.candidateId) subsByCand.set(s.candidateId, s)
  })

  return (
    <section className="rc-grid-3" aria-label="7CodeArena Specialized Hiring Intelligence">
      {/* A. Skill-Based Hiring */}
      <article className="rc-card">
        <div className="rc-card-head">
          <div className="rc-card-title-wrap">
            <div className="rc-quick-icon"><RIcon name="code" size={16} /></div>
            <div>
              <h2 className="rc-card-title">Skill-Based Hiring</h2>
              <div className="rc-card-sub">Verified coding rounds & technical scorecards</div>
            </div>
          </div>
          <Link to={`${basePath}/assessments`} className="rc-btn sm">Tests</Link>
        </div>

        <div className="rc-cand-list">
          {candidates.slice(0, 3).map((c) => {
            const sub = subsByCand.get(c.id)
            const skillPairs = c.skills && !Array.isArray(c.skills)
              ? Object.entries(c.skills).slice(0, 3)
              : (Array.isArray(c.skills) ? c.skills.slice(0, 3).map(s => [s, null]) : [])

            return (
              <div
                key={c.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: 9,
                  border: '1px solid #EAEEF2',
                  background: '#F9FAFB',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>{c.name}</strong>
                  {sub ? (
                    <span className={`rc-badge ${sub.flags === 'Clean' ? 'ok' : 'warn'}`}>
                      {sub.score}/{sub.maxScore || 100} · {sub.flags}
                    </span>
                  ) : (
                    <span className="rc-badge">No test yet</span>
                  )}
                </div>
                <div className="rc-skill-row">
                  {skillPairs.map(([sk, val]) => (
                    <span key={sk} className="rc-skill-chip">
                      {sk}{val != null ? ` ${val}%` : ''}
                    </span>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </article>

      {/* B. Campus Hiring Hub */}
      <article className="rc-card">
        <div className="rc-card-head">
          <div className="rc-card-title-wrap">
            <div className="rc-quick-icon"><RIcon name="campus" size={16} /></div>
            <div>
              <h2 className="rc-card-title">Campus Hiring Hub</h2>
              <div className="rc-card-sub">College drives, CGPA rules & placement rounds</div>
            </div>
          </div>
          <Link to={`${basePath}/campus-hiring`} className="rc-btn sm primary">Manage</Link>
        </div>

        {campusDrives.length === 0 ? (
          <div style={{ padding: 18, textAlign: 'center', color: '#667085', fontSize: 12.5 }}>
            No campus drives created yet. Launch a college drive to track placement rounds.
          </div>
        ) : (
          <div className="rc-cand-list">
            {campusDrives.slice(0, 2).map((d) => (
              <div
                key={d.id}
                style={{
                  padding: '11px 12px',
                  borderRadius: 9,
                  border: '1px solid #EAEEF2',
                  background: '#F9FAFB',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 13 }}>{d.title}</strong>
                  <span className={`rc-badge ${d.status === 'Active' ? 'ok' : 'info'}`}>{d.status}</span>
                </div>
                <div style={{ fontSize: 11.5, color: '#667085' }}>
                  {(d.colleges || []).slice(0, 2).join(', ')}{d.colleges?.length > 2 ? ` +${d.colleges.length - 2}` : ''} · Min CGPA {d.minCgpa}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                  <span className="rc-badge primary">Stage: {d.currentRound}</span>
                  <span style={{ color: '#344054', fontWeight: 600 }}>{d.registeredStudents || 0} registered</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <Link to={`${basePath}/campus-hiring?create=true`} className="rc-btn sm accent" style={{ alignSelf: 'flex-start' }}>
          + Create Campus Drive
        </Link>
      </article>

      {/* C. Developer Portfolio Intelligence */}
      <article className="rc-card">
        <div className="rc-card-head">
          <div className="rc-card-title-wrap">
            <div className="rc-quick-icon"><RIcon name="award" size={16} /></div>
            <div>
              <h2 className="rc-card-title">Developer Portfolio Intelligence</h2>
              <div className="rc-card-sub">GitHub signals, live projects & assessment proof</div>
            </div>
          </div>
          <Link to={`${basePath}/talent-pool`} className="rc-btn sm">Talent Pool</Link>
        </div>

        <div className="rc-cand-list">
          {candidates.slice(0, 3).map((c) => {
            const sub = subsByCand.get(c.id)
            return (
              <div
                key={c.id}
                style={{
                  padding: '10px 12px',
                  borderRadius: 9,
                  border: '1px solid #EAEEF2',
                  background: '#F9FAFB',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <strong style={{ fontSize: 13 }}>{c.name}</strong>
                  <div style={{ fontSize: 11.5, color: '#667085' }}>
                    {c.college || c.role} · {sub ? `${sub.testTitle} (${sub.score}%)` : 'Assessment pending'}
                  </div>
                </div>
                <button
                  type="button"
                  className="rc-btn sm"
                  onClick={() => onInspectCandidate && onInspectCandidate(c)}
                >
                  Inspect
                </button>
              </div>
            )
          })}
        </div>
      </article>
    </section>
  )
}
