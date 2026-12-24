import { Link } from 'react-router-dom'
import { RIcon } from './RecruiterIcons.jsx'
import { useScrollLock } from '../../utils/scrollLock.js'

function maskAadhaarDisplay(val) {
  if (!val) return ''
  const s = String(val)
  const digits = s.replace(/\D/g, '')
  if (digits.length === 12) return `XXXX-XXXX-${digits.slice(-4)}`
  return s
}

export default function CandidateProfileModal({
  candidate,
  submissions = [],
  profileFallback = null,
  basePath = '/recruiter',
  onClose,
  onUpdateStatus
}) {
  useScrollLock(Boolean(candidate))
  if (!candidate) return null

  const candSubs = submissions.filter(
    s => s.candidateId === candidate.id || s.candidateName === candidate.name
  )
  const isPrimaryProfile = profileFallback && (
    profileFallback.email === candidate.email || profileFallback.name === candidate.name
  )

  const links = candidate.links || (isPrimaryProfile ? profileFallback.links : null)
  const projects = candidate.projects || (isPrimaryProfile ? profileFallback.projects : [])
  const experience = candidate.experienceList || (isPrimaryProfile ? profileFallback.experience : [])
  const skillEntries = candidate.skills
    ? (Array.isArray(candidate.skills)
        ? candidate.skills.map(s => [s, null])
        : Object.entries(candidate.skills))
    : []

  return (
    <div className="scrim" onClick={onClose} style={{ zIndex: 90 }}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Candidate profile for ${candidate.name}`}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 680 }}
      >
        <div className="card-h">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="rc-avatar">
              {(candidate.name || 'C').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
            </div>
            <div>
              <h2 style={{ margin: 0 }}>{candidate.name}</h2>
              <div style={{ fontSize: 12.5, color: '#667085' }}>
                {candidate.role} · {candidate.college || 'Institution'} {candidate.cgpa ? `· CGPA ${candidate.cgpa}` : ''}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {candidate.ai != null && <span className="rc-badge ok">AI Match {candidate.ai}%</span>}
            <button type="button" className="rc-btn sm" onClick={onClose}>Close</button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12.5, color: '#475467', padding: '10px 12px', background: '#F6F8FA', borderRadius: 9, border: '1px solid #DDE3E8' }}>
          <span><strong>Status:</strong> {candidate.status}</span>
          {candidate.email && <span><strong>Email:</strong> {candidate.email}</span>}
          {candidate.phone && <span><strong>Phone:</strong> {candidate.phone}</span>}
          {(candidate.aadhaarMasked || candidate.aadhaar || candidate.aadhaarNumber) && (
            <span><strong>Aadhaar:</strong> {maskAadhaarDisplay(candidate.aadhaarMasked || candidate.aadhaar || candidate.aadhaarNumber)}</span>
          )}
        </div>

        {/* Technical Skill Breakdown */}
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#344054', marginBottom: 8 }}>
            Verified Technical Skills
          </div>
          {skillEntries.length === 0 ? (
            <p className="muted">No skills recorded.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {skillEntries.map(([sk, val]) => (
                <div key={sk} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
                  <span style={{ width: 105, fontWeight: 600 }}>{sk}</span>
                  <div style={{ flex: 1, height: 8, background: '#EAEEF2', borderRadius: 99, overflow: 'hidden' }}>
                    <div style={{ width: `${val != null ? val : 75}%`, height: '100%', background: '#3A0F34' }} />
                  </div>
                  <strong style={{ minWidth: 36, textAlign: 'right' }}>{val != null ? `${val}%` : 'Listed'}</strong>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Developer Portfolio Intelligence */}
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#344054', marginBottom: 8 }}>
            Developer Portfolio Intelligence
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            {links?.github ? (
              <a href={links.github} target="_blank" rel="noreferrer" className="rc-btn sm">
                <RIcon name="code" size={13} /> GitHub Profile
              </a>
            ) : (
              <span className="rc-badge">GitHub: Not provided</span>
            )}
            {links?.portfolio ? (
              <a href={links.portfolio} target="_blank" rel="noreferrer" className="rc-btn sm">
                Live Portfolio
              </a>
            ) : (
              <span className="rc-badge">Portfolio: Not provided</span>
            )}
            {links?.codingProfile ? (
              <a href={links.codingProfile} target="_blank" rel="noreferrer" className="rc-btn sm">
                Coding Profile
              </a>
            ) : null}
          </div>

          {projects && projects.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {projects.map((p, idx) => (
                <div key={idx} style={{ padding: 10, borderRadius: 8, background: '#F9FAFB', border: '1px solid #DDE3E8' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13 }}>{p.name}</strong>
                    <span className="rc-badge info">{p.tech}</span>
                  </div>
                  <p style={{ fontSize: 12, color: '#475467', marginTop: 4 }}>{p.description}</p>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: '#667085' }}>
              No public repositories or live projects attached on this candidate record yet.
            </div>
          )}

          {experience && experience.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Experience</div>
              {experience.map((ex, i) => (
                <div key={i} style={{ fontSize: 12, color: '#344054' }}>
                  • <strong>{ex.title}</strong> at {ex.company} ({ex.type})
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Assessment History */}
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#344054', marginBottom: 8 }}>
            Assessment History
          </div>
          {candSubs.length === 0 ? (
            <div style={{ fontSize: 12, color: '#667085' }}>No verified assessment submissions recorded yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {candSubs.map((s) => (
                <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderRadius: 8, background: '#F6F8FA', border: '1px solid #DDE3E8', fontSize: 12.5 }}>
                  <div>
                    <strong>{s.testTitle}</strong> · <span style={{ color: '#667085' }}>{s.submittedAt || s.date}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <strong>{s.score}/{s.maxScore || 100}</strong>
                    <span className={`rc-badge ${s.flags === 'Clean' ? 'ok' : 'warn'}`}>{s.flags || s.status}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {onUpdateStatus && (
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, borderTop: '1px solid #EAEEF2', paddingTop: 12 }}>
            <Link
              to={`${basePath}/messages?candidateId=${encodeURIComponent(candidate.id)}`}
              className="rc-btn sm"
              onClick={onClose}
            >
              Message Candidate
            </Link>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="rc-btn sm danger"
                onClick={() => { onUpdateStatus(candidate.id, 'Rejected'); onClose() }}
              >
                Reject
              </button>
              <button
                type="button"
                className="rc-btn sm ok"
                onClick={() => { onUpdateStatus(candidate.id, 'Shortlisted'); onClose() }}
              >
                Shortlist Candidate
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
