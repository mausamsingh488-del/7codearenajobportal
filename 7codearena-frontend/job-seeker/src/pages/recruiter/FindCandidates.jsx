import { useState, useMemo, useEffect } from 'react'
import { useOutletContext, useNavigate } from 'react-router-dom'
import { api } from '../../utils/api.js'
import { RIcon } from '../../components/recruiter/RecruiterIcons.jsx'
import CandidateProfileModal from '../../components/recruiter/CandidateProfileModal.jsx'

export default function FindCandidates({ basePath = '/recruiter' }) {
  const { candidates = [], setCandidates, profile } = useOutletContext() || {}
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [skillFilter, setSkillFilter] = useState('All')
  const [minCgpa, setMinCgpa] = useState('0')
  const [minAi, setMinAi] = useState('0')
  const [statusFilter, setStatusFilter] = useState('All')
  const [submissions, setSubmissions] = useState([])
  const [loadingSubs, setLoadingSubs] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [inspectCand, setInspectCand] = useState(null)
  const [notice, setNotice] = useState('')
  const [noticeTone, setNoticeTone] = useState('ok')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 6

  useEffect(() => {
    setLoadingSubs(true)
    api.getSubmissions()
      .then(data => {
        if (Array.isArray(data)) setSubmissions(data)
        setLoadError('')
      })
      .catch(err => setLoadError(err.message || 'Could not load submissions.'))
      .finally(() => setLoadingSubs(false))
  }, [])

  const allSkills = useMemo(() => {
    const set = new Set()
    candidates.forEach(c => {
      if (Array.isArray(c.skills)) c.skills.forEach(s => set.add(s))
      else if (c.skills && typeof c.skills === 'object') Object.keys(c.skills).forEach(s => set.add(s))
    })
    return ['All', ...Array.from(set)]
  }, [candidates])

  const filtered = useMemo(() => {
    return candidates.filter(c => {
      const q = query.trim().toLowerCase()
      const skillNames = Array.isArray(c.skills) ? c.skills : Object.keys(c.skills || {})
      const matchesQ = !q ||
        (c.name || '').toLowerCase().includes(q) ||
        (c.role || '').toLowerCase().includes(q) ||
        (c.college || '').toLowerCase().includes(q) ||
        skillNames.some(s => s.toLowerCase().includes(q))

      const matchesSkill = skillFilter === 'All' || skillNames.some(s => s.toLowerCase() === skillFilter.toLowerCase())
      const matchesCgpa = (Number(c.cgpa) || 0) >= Number(minCgpa)
      const matchesAi = (Number(c.ai) || 0) >= Number(minAi)
      const matchesStatus = statusFilter === 'All' || (c.status || '').toLowerCase() === statusFilter.toLowerCase()
      return matchesQ && matchesSkill && matchesCgpa && matchesAi && matchesStatus
    })
  }, [candidates, query, skillFilter, minCgpa, minAi, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  useEffect(() => { setPage(1) }, [query, skillFilter, minCgpa, minAi, statusFilter])

  const updateStatus = async (id, status) => {
    const previous = candidates
    if (setCandidates) {
      setCandidates(prev => prev.map(c => (c.id === id ? { ...c, status } : c)))
    }
    try {
      await api.updateCandidateStatus(id, status)
      setNoticeTone('ok')
      setNotice(`Candidate status updated to "${status}".`)
      setTimeout(() => setNotice(''), 3000)
    } catch (err) {
      if (setCandidates) setCandidates(previous)
      setNoticeTone('bad')
      setNotice(err.message || 'Could not update candidate status.')
      setTimeout(() => setNotice(''), 4000)
    }
  }

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="rc-welcome">
        <div>
          <span className="rc-welcome-eyebrow"><RIcon name="search" size={12} /> Talent Discovery</span>
          <h1>Find Candidates</h1>
          <p>Search verified engineers by technical skills, CGPA, AI readiness score, and pipeline stage.</p>
        </div>
        <button type="button" className="rc-btn primary" onClick={() => navigate(`${basePath}/talent-pool`)}>
          Open Talent Pool
        </button>
      </div>

      {notice && (
        <div className={`rc-badge ${noticeTone === 'bad' ? 'bad' : 'ok'}`} role={noticeTone === 'bad' ? 'alert' : 'status'} style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>
          {notice}
        </div>
      )}
      {loadError && <div className="rc-badge warn" role="alert" style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>{loadError}</div>}

      <section className="rc-card">
        <div className="form">
          <label className="field">
            <span>Search Keyword / College / Skill</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. React, IIT Kharagpur, Python..."
            />
          </label>
          <label className="field">
            <span>Technical Skill</span>
            <select value={skillFilter} onChange={(e) => setSkillFilter(e.target.value)}>
              {allSkills.map(sk => <option key={sk} value={sk}>{sk}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Min CGPA</span>
            <select value={minCgpa} onChange={(e) => setMinCgpa(e.target.value)}>
              <option value="0">Any CGPA</option>
              <option value="7.0">7.0+</option>
              <option value="7.5">7.5+</option>
              <option value="8.0">8.0+</option>
              <option value="8.5">8.5+</option>
            </select>
          </label>
          <label className="field">
            <span>Min AI Match %</span>
            <select value={minAi} onChange={(e) => setMinAi(e.target.value)}>
              <option value="0">Any Score</option>
              <option value="70">70%+</option>
              <option value="80">80%+</option>
              <option value="90">90%+</option>
            </select>
          </label>
          <label className="field">
            <span>Stage</span>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="All">All Stages</option>
              <option value="New">New</option>
              <option value="Under review">Under review</option>
              <option value="Pending">Pending</option>
              <option value="Shortlisted">Shortlisted</option>
              <option value="Rejected">Rejected</option>
            </select>
          </label>
        </div>
      </section>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13, color: '#667085', fontWeight: 600 }}>
        <span>Showing {paged.length} of {filtered.length} matching candidate(s) ({candidates.length} total){loadingSubs ? ' · Syncing assessments...' : ''}</span>
        {totalPages > 1 && <span>Page {safePage} of {totalPages}</span>}
      </div>

      {filtered.length === 0 ? (
        <section className="rc-card" style={{ textAlign: 'center', padding: 36 }}>
          <p className="muted">No candidates match those filters. Try widening skill or CGPA criteria.</p>
        </section>
      ) : (
        <>
          <div className="rc-grid-2">
            {paged.map(c => {
            const skillPairs = Array.isArray(c.skills)
              ? c.skills.map(s => [s, null])
              : Object.entries(c.skills || {})
            return (
              <article key={c.id} className="rc-cand-card">
                <div className="rc-cand-top">
                  <div className="rc-cand-id">
                    <div className="rc-avatar">
                      {(c.name || 'C').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong>{c.name}</strong>
                        <span className="rc-badge info">{c.status}</span>
                      </div>
                      <div className="rc-cand-meta">
                        <span>{c.role}</span>
                        <span>· {c.college || 'College'}</span>
                        <span>· CGPA {c.cgpa || '—'}</span>
                      </div>
                    </div>
                  </div>
                  {c.ai != null && <span className="rc-badge ok">AI {c.ai}%</span>}
                </div>

                <div className="rc-skill-row">
                  {skillPairs.map(([sk, val]) => (
                    <span key={sk} className="rc-skill-chip">{sk}{val != null ? ` ${val}%` : ''}</span>
                  ))}
                </div>

                <div className="rc-cand-actions">
                  <button type="button" className="rc-btn sm" onClick={() => setInspectCand(c)}>
                    View Portfolio & Skills
                  </button>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="rc-btn sm ok"
                      disabled={c.status === 'Shortlisted'}
                      onClick={() => updateStatus(c.id, 'Shortlisted')}
                    >
                      {c.status === 'Shortlisted' ? 'Shortlisted' : 'Shortlist'}
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
          </div>
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>Page {safePage} of {totalPages}</span>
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
