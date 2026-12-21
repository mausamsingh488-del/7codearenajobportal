import { useState, useEffect, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { api } from '../../utils/api.js'
import { RIcon } from '../../components/recruiter/RecruiterIcons.jsx'
import CandidateProfileModal from '../../components/recruiter/CandidateProfileModal.jsx'

export default function TalentPool({ basePath = '/recruiter' }) {
  const { candidates = [], setCandidates, profile } = useOutletContext() || {}
  const [submissions, setSubmissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 6
  const [inspectCand, setInspectCand] = useState(null)
  const [viewMode, setViewMode] = useState('all') // 'all' | 'verified'

  useEffect(() => {
    setLoading(true)
    api.getSubmissions()
      .then(data => {
        if (Array.isArray(data)) setSubmissions(data)
        setError('')
      })
      .catch(err => setError(err.message || 'Unable to load assessment records.'))
      .finally(() => setLoading(false))
  }, [])

  const subsByCand = useMemo(() => {
    const map = new Map()
    submissions.forEach(s => {
      if (s.candidateId) map.set(s.candidateId, s)
    })
    return map
  }, [submissions])

  const displayList = useMemo(() => {
    const base = viewMode === 'verified' ? candidates.filter(c => subsByCand.has(c.id)) : candidates
    const q = search.trim().toLowerCase()
    if (!q) return base
    return base.filter(c => {
      const sk = Array.isArray(c.skills) ? c.skills.join(' ') : Object.keys(c.skills || {}).join(' ')
      return `${c.name || ''} ${c.role || ''} ${c.college || ''} ${sk}`.toLowerCase().includes(q)
    })
  }, [candidates, subsByCand, viewMode, search])

  const totalPages = Math.max(1, Math.ceil(displayList.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedList = displayList.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  useEffect(() => { setPage(1) }, [viewMode, search])

  const updateStatus = async (id, status) => {
    const previous = candidates
    if (setCandidates) setCandidates(prev => prev.map(c => (c.id === id ? { ...c, status } : c)))
    try {
      await api.updateCandidateStatus(id, status)
      setNotice(`Candidate status updated to "${status}".`)
      setTimeout(() => setNotice(''), 3000)
    } catch (err) {
      if (setCandidates) setCandidates(previous)
      setError(err.message || 'Could not update candidate status.')
    }
  }

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="rc-welcome">
        <div>
          <span className="rc-welcome-eyebrow"><RIcon name="award" size={12} /> Developer Portfolio Intelligence</span>
          <h1>Talent Pool &amp; Verified Portfolios</h1>
          <p>Inspect coding assessment proof, GitHub links, live projects, and technical readiness across your talent pool.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, skill, college..."
            aria-label="Search talent pool"
          />
          <button
            type="button"
            className={`rc-btn sm ${viewMode === 'all' ? 'primary' : ''}`}
            onClick={() => setViewMode('all')}
          >
            All Talent ({candidates.length})
          </button>
          <button
            type="button"
            className={`rc-btn sm ${viewMode === 'verified' ? 'primary' : ''}`}
            onClick={() => setViewMode('verified')}
          >
            Assessment Verified ({candidates.filter(c => subsByCand.has(c.id)).length})
          </button>
        </div>
      </div>

      {notice && <div className="rc-badge ok" role="status" style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>{notice}</div>}
      {error && <div className="rc-badge warn" role="alert" style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>{error}</div>}

      {loading && submissions.length === 0 ? (
        <section className="rc-card"><p className="muted">Loading verified talent records...</p></section>
      ) : pagedList.length === 0 ? (
        <section className="rc-card" style={{ textAlign: 'center', padding: 36 }}>
          <p className="muted">No candidates in your talent pool match this filter.</p>
        </section>
      ) : (
        <>
          <div className="rc-grid-2">
            {pagedList.map(c => {
              const sub = subsByCand.get(c.id)
              const isPrimary = profile && (profile.email === c.email || profile.name === c.name)
              const projects = c.projects || (isPrimary ? profile.projects : [])
              const links = c.links || (isPrimary ? profile.links : null)
              const skillEntries = Array.isArray(c.skills)
                ? c.skills.map(s => [s, null])
                : Object.entries(c.skills || {})

              return (
                <article key={c.id} className="rc-card">
                  <div className="rc-cand-top">
                    <div className="rc-cand-id">
                      <div className="rc-avatar">
                        {(c.name || 'C').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <strong style={{ fontSize: 15 }}>{c.name}</strong>
                          <span className="rc-badge primary">{c.status}</span>
                        </div>
                        <div style={{ fontSize: 12, color: '#667085' }}>
                          {c.role} · {c.college || 'University'} · CGPA {c.cgpa || '—'}
                        </div>
                      </div>
                    </div>
                    {c.ai != null && <span className="rc-badge ok">AI {c.ai}%</span>}
                  </div>

                  <div className="rc-skill-row">
                    {skillEntries.map(([sk, val]) => (
                      <span key={sk} className="rc-skill-chip">{sk}{val != null ? ` · ${val}%` : ''}</span>
                    ))}
                  </div>

                  <div style={{ padding: 10, borderRadius: 8, background: '#F6F8FA', border: '1px solid #DDE3E8', fontSize: 12.5 }}>
                    <div style={{ fontWeight: 700, marginBottom: 4 }}>Portfolio &amp; Assessment Signals</div>
                    <div>
                      <strong>Assessment:</strong>{' '}
                      {sub ? `${sub.testTitle} (${sub.score}/${sub.maxScore || 100} · ${sub.flags})` : 'Pending submission'}
                    </div>
                    <div>
                      <strong>Live Projects:</strong>{' '}
                      {projects && projects.length ? projects.map(p => p.name).join(', ') : 'No projects linked yet'}
                    </div>
                    <div>
                      <strong>GitHub / Portfolio:</strong>{' '}
                      {links?.github || links?.portfolio ? (
                        <span>{[links.github && 'GitHub', links.portfolio && 'Portfolio', links.codingProfile && 'LeetCode'].filter(Boolean).join(' · ')}</span>
                      ) : 'Not linked yet'}
                    </div>
                  </div>

                  <div className="rc-cand-actions">
                    <button type="button" className="rc-btn sm" onClick={() => setInspectCand(c)}>
                      Open Portfolio Intelligence
                    </button>
                    <button
                      type="button"
                      className="rc-btn sm ok"
                      disabled={c.status === 'Shortlisted'}
                      onClick={() => updateStatus(c.id, 'Shortlisted')}
                    >
                      {c.status === 'Shortlisted' ? 'Shortlisted' : 'Shortlist'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>Page {safePage} of {totalPages} ({displayList.length} total)</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="rc-btn sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</button>
                <button type="button" className="rc-btn sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</button>
              </div>
            </div>
          )}
        </>
      )}

      <CandidateProfileModal
        candidate={inspectCand}
        submissions={submissions}
        profileFallback={profile}
        basePath={basePath}
        onClose={() => setInspectCand(null)}
        onUpdateStatus={updateStatus}
      />
    </div>
  )
}
