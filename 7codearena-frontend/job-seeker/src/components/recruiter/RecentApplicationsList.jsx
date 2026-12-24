import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../utils/api.js'
import { useScrollLock } from '../../utils/scrollLock.js'
import { RIcon } from './RecruiterIcons.jsx'

const STATUS_TONE = {
  New: 'info',
  'Under review': 'warn',
  Pending: 'warn',
  Shortlisted: 'ok',
  Selected: 'ok',
  Hired: 'ok',
  Rejected: 'bad'
}

function getSkillsArray(skills) {
  if (!skills) return []
  if (Array.isArray(skills)) return skills.map(s => ({ name: s, score: null }))
  return Object.entries(skills).map(([name, score]) => ({ name, score }))
}

export default function RecentApplicationsList({
  candidates = [],
  onUpdateStatus,
  onViewProfile,
  basePath = '/recruiter'
}) {
  const navigate = useNavigate()
  const [msgTarget, setMsgTarget] = useState(null)
  const [msgText, setMsgText] = useState('')
  const [sending, setSending] = useState(false)
  useScrollLock(Boolean(msgTarget))
  const [toast, setToast] = useState('')

  const notify = (text) => {
    setToast(text)
    setTimeout(() => setToast(''), 3500)
  }

  const handleSendMessage = async (e) => {
    e.preventDefault()
    if (!msgTarget || !msgText.trim() || sending) return
    setSending(true)
    try {
      await api.sendMessage(msgText.trim(), msgTarget.id, 'recruiter', 'Talent Team')
      notify(`Message sent to ${msgTarget.name}`)
      setMsgTarget(null)
      setMsgText('')
    } catch (err) {
      notify(`Could not send message: ${err.message}`)
    } finally {
      setSending(false)
    }
  }

  return (
    <section className="rc-card" aria-label="Recent Applications">
      <div className="rc-card-head">
        <div className="rc-card-title-wrap">
          <RIcon name="users" size={18} />
          <div>
            <h2 className="rc-card-title">Recent Applications</h2>
            <div className="rc-card-sub">Review candidate fit, skills & trigger instant stage actions</div>
          </div>
        </div>
        <Link to={`${basePath}/applicants`} className="rc-btn sm">
          View All Applications <RIcon name="arrowUpRight" size={13} />
        </Link>
      </div>

      {toast && (
        <div className="rc-badge ok" role="status" style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>
          {toast}
        </div>
      )}

      {candidates.length === 0 ? (
        <div style={{ padding: 28, textAlign: 'center', color: '#667085', fontSize: 13 }}>
          No applications received yet. Post an active job to start receiving candidates.
        </div>
      ) : (
        <div className="rc-cand-list">
          {candidates.slice(0, 4).map((c) => {
            const initials = (c.name || 'Candidate')
              .split(' ')
              .map(w => w[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()
            const skills = getSkillsArray(c.skills)

            return (
              <article key={c.id} className="rc-cand-card">
                <div className="rc-cand-top">
                  <div className="rc-cand-id">
                    {c.photoURL ? (
                      <img
                        src={c.photoURL}
                        alt={c.name}
                        style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'cover' }}
                      />
                    ) : (
                      <div className="rc-avatar">{initials}</div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 14, color: '#101828' }}>{c.name}</strong>
                        <span className={`rc-badge ${STATUS_TONE[c.status] || 'primary'}`}>{c.status}</span>
                      </div>
                      <div className="rc-cand-meta">
                        <span>{c.role}</span>
                        <span>· {c.experience || (c.college ? `${c.college} (CGPA ${c.cgpa || '—'})` : 'Experience not listed')}</span>
                        <span>· Applied {c.applied || 'Recently'}</span>
                      </div>
                    </div>
                  </div>

                  {c.ai != null && (
                    <span className={`rc-badge ${c.ai >= 80 ? 'ok' : 'info'}`}>
                      AI Match {c.ai}%
                    </span>
                  )}
                </div>

                {skills.length > 0 && (
                  <div className="rc-skill-row">
                    {skills.slice(0, 4).map((sk) => (
                      <span key={sk.name} className="rc-skill-chip">
                        {sk.name}{sk.score != null ? ` · ${sk.score}%` : ''}
                      </span>
                    ))}
                  </div>
                )}

                <div className="rc-cand-actions">
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="rc-btn sm"
                      onClick={() => (onViewProfile ? onViewProfile(c) : navigate(`${basePath}/applicants?candidate=${c.id}`))}
                    >
                      View Profile
                    </button>
                    <button
                      type="button"
                      className="rc-btn sm"
                      onClick={() => {
                        setMsgTarget(c)
                        setMsgText(`Hi ${c.name}, we reviewed your profile for ${c.role} on 7CodeArena and would like to connect.`)
                      }}
                    >
                      <RIcon name="message" size={13} /> Message
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="rc-btn sm danger"
                      disabled={c.status === 'Rejected'}
                      onClick={() => onUpdateStatus && onUpdateStatus(c.id, 'Rejected')}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="rc-btn sm ok"
                      disabled={c.status === 'Shortlisted'}
                      onClick={() => onUpdateStatus && onUpdateStatus(c.id, 'Shortlisted')}
                    >
                      {c.status === 'Shortlisted' ? 'Shortlisted' : 'Shortlist'}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {msgTarget && (
        <div className="scrim" onClick={() => setMsgTarget(null)} style={{ zIndex: 90 }}>
          <div className="modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="card-h">
              <h2 style={{ margin: 0 }}>Message {msgTarget.name}</h2>
              <button type="button" className="rc-btn sm" onClick={() => setMsgTarget(null)}>Close</button>
            </div>
            <form onSubmit={handleSendMessage} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="field">
                <span>Role: {msgTarget.role}</span>
                <textarea
                  rows="4"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  required
                />
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="rc-btn sm" onClick={() => navigate(`${basePath}/messages`)}>
                  Open Full Inbox
                </button>
                <button type="submit" className="rc-btn sm primary" disabled={sending}>
                  {sending ? 'Sending...' : 'Send Message'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
