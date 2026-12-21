import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../../utils/api.js'
import { RIcon } from '../../components/recruiter/RecruiterIcons.jsx'

const COLLEGES = [
  'IIT Kharagpur', 'Jadavpur University', 'NIT Durgapur',
  'IIEST Shibpur', 'Heritage Institute', 'BITS Pilani', 'NIT Trichy'
]

export default function CampusHiring() {
  const [searchParams] = useSearchParams()
  const [drives, setDrives] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [modeFilter, setModeFilter] = useState('All')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 4
  const [showCreator, setShowCreator] = useState(searchParams.get('create') === 'true')
  const [toast, setToast] = useState('')
  const [toastTone, setToastTone] = useState('ok')
  const [form, setForm] = useState({
    title: 'Spring 2027 Engineering Cohort',
    colleges: ['IIT Kharagpur', 'Jadavpur University'],
    targetRoles: 'Frontend Engineer, Backend Developer Intern',
    minCgpa: '7.5',
    maxBacklogs: '0',
    driveDate: '2026-12-22',
    mode: 'Hybrid'
  })

  const showToast = (msg, tone = 'ok') => {
    setToastTone(tone)
    setToast(msg)
    setTimeout(() => setToast(''), 4000)
  }

  const loadDrives = async () => {
    setLoading(true)
    try {
      const data = await api.getCampusDrives()
      if (Array.isArray(data)) setDrives(data)
      setLoadError('')
    } catch (err) {
      setLoadError(err.message || 'Unable to load campus drives.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDrives()
  }, [])

  const toggleCollege = (col) => {
    setForm(prev => ({
      ...prev,
      colleges: prev.colleges.includes(col)
        ? prev.colleges.filter(c => c !== col)
        : [...prev.colleges, col]
    }))
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) {
      showToast('Campus drive title is required.', 'bad')
      return
    }
    try {
      const created = await api.createCampusDrive({
        ...form,
        targetRoles: form.targetRoles.split(',').map(s => s.trim()).filter(Boolean)
      })
      setDrives(prev => [created, ...prev])
      setShowCreator(false)
      showToast(`Campus drive "${created.title}" launched successfully.`, 'ok')
    } catch (err) {
      showToast(`Error creating campus drive: ${err.message}`, 'bad')
    }
  }

  const advanceRound = async (drive) => {
    const rounds = drive.rounds || []
    const currentIdx = rounds.findIndex(r => r.name === drive.currentRound)
    const nextRound = rounds[currentIdx + 1]?.name || drive.currentRound
    const updatedRounds = rounds.map((r, i) => ({
      ...r,
      status: i <= currentIdx ? 'Completed' : i === currentIdx + 1 ? 'In Progress' : 'Upcoming'
    }))
    try {
      const updated = await api.updateCampusDrive(drive.id, {
        currentRound: nextRound,
        rounds: updatedRounds
      })
      setDrives(prev => prev.map(d => (d.id === drive.id ? updated : d)))
      showToast(`Advanced "${drive.title}" to ${nextRound}.`, 'ok')
    } catch (err) {
      showToast(`Could not advance round: ${err.message}`, 'bad')
    }
  }

  const filteredDrives = useMemo(() => {
    const q = search.trim().toLowerCase()
    return drives.filter((d) => {
      const matchesMode = modeFilter === 'All' || (d.mode || 'Hybrid') === modeFilter
      const matchesQ = !q || `${d.title || ''} ${(d.colleges || []).join(' ')} ${(d.targetRoles || []).join(' ')}`.toLowerCase().includes(q)
      return matchesMode && matchesQ
    })
  }, [drives, search, modeFilter])

  const totalPages = Math.max(1, Math.ceil(filteredDrives.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedDrives = filteredDrives.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  useEffect(() => { setPage(1) }, [search, modeFilter])

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="rc-welcome">
        <div>
          <span className="rc-welcome-eyebrow"><RIcon name="campus" size={12} /> University &amp; Cohort Recruiting</span>
          <h1>Campus Hiring Hub</h1>
          <p>Create campus placement drives, configure college eligibility rules, and track live hiring rounds.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search drive, college, role..."
            aria-label="Search campus drives"
          />
          <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)} aria-label="Filter campus mode">
            <option value="All">All Modes</option>
            <option value="Online">Online</option>
            <option value="Hybrid">Hybrid</option>
            <option value="On-Campus">On-Campus</option>
          </select>
          <button type="button" className="rc-btn primary" onClick={() => setShowCreator(!showCreator)}>
            <RIcon name="plusCircle" size={15} /> {showCreator ? 'Close Builder' : 'Create Campus Drive'}
          </button>
        </div>
      </div>

      {loadError && <div className="rc-badge warn" role="alert" style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>{loadError}</div>}
      {toast && (
        <div className={`rc-badge ${toastTone === 'bad' ? 'bad' : 'ok'}`} role={toastTone === 'bad' ? 'alert' : 'status'} style={{ alignSelf: 'flex-start', padding: '6px 12px' }}>
          {toast}
        </div>
      )}

      {showCreator && (
        <section className="rc-card">
          <h2 className="rc-card-title">Launch New Campus Drive</h2>
          <form onSubmit={handleCreate} className="form">
            <label className="field">
              <span>Drive Title</span>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Target Roles (comma separated)</span>
              <input
                value={form.targetRoles}
                onChange={(e) => setForm({ ...form, targetRoles: e.target.value })}
                required
              />
            </label>
            <label className="field">
              <span>Minimum CGPA</span>
              <input value={form.minCgpa} onChange={(e) => setForm({ ...form, minCgpa: e.target.value })} />
            </label>
            <label className="field">
              <span>Max Active Backlogs</span>
              <input value={form.maxBacklogs} onChange={(e) => setForm({ ...form, maxBacklogs: e.target.value })} />
            </label>
            <label className="field">
              <span>Drive Date</span>
              <input type="date" value={form.driveDate} onChange={(e) => setForm({ ...form, driveDate: e.target.value })} />
            </label>
            <label className="field">
              <span>Mode</span>
              <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
                <option value="Online">Online</option>
                <option value="Hybrid">Hybrid</option>
                <option value="On-Campus">On-Campus</option>
              </select>
            </label>

            <div className="wide">
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>Select Partner Colleges</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {COLLEGES.map(col => (
                  <button
                    key={col}
                    type="button"
                    className={`rc-btn sm ${form.colleges.includes(col) ? 'primary' : ''}`}
                    onClick={() => toggleCollege(col)}
                  >
                    {form.colleges.includes(col) ? '✓ ' : '+ '}
                    {col}
                  </button>
                ))}
              </div>
            </div>

            <div className="wide" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="rc-btn" onClick={() => setShowCreator(false)}>Cancel</button>
              <button type="submit" className="rc-btn primary">Launch Campus Drive</button>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <section className="rc-card"><p className="muted">Loading campus drives...</p></section>
      ) : pagedDrives.length === 0 ? (
        <section className="rc-card" style={{ textAlign: 'center', padding: 32 }}>
          <p className="muted">No campus drives match this filter. Click &quot;Create Campus Drive&quot; above to begin.</p>
        </section>
      ) : (
        <>
          <div className="rc-grid-2">
            {pagedDrives.map(drive => (
            <article key={drive.id} className="rc-card">
              <div className="rc-card-head">
                <div>
                  <h2 className="rc-card-title">{drive.title}</h2>
                  <div className="rc-card-sub">
                    {drive.driveDate} · {drive.mode} · Min CGPA {drive.minCgpa} · Max Backlogs {drive.maxBacklogs}
                  </div>
                </div>
                <span className={`rc-badge ${drive.status === 'Active' ? 'ok' : 'info'}`}>{drive.status}</span>
              </div>

              <div className="rc-skill-row">
                {(drive.colleges || []).map(col => (
                  <span key={col} className="rc-skill-chip">{col}</span>
                ))}
              </div>

              <div style={{ fontSize: 12.5, color: '#344054' }}>
                <strong>Roles:</strong> {(drive.targetRoles || []).join(', ')}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }}>
                {(drive.rounds || []).map(r => (
                  <div
                    key={r.name}
                    style={{
                      padding: 9,
                      borderRadius: 8,
                      border: `1px solid ${r.name === drive.currentRound ? '#3A0F34' : '#DDE3E8'}`,
                      background: r.name === drive.currentRound ? '#F7EFF6' : '#F9FAFB'
                    }}
                  >
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: '#101828' }}>{r.name}</div>
                    <div style={{ fontSize: 11, color: '#667085', marginTop: 2 }}>{r.status} · {r.count || 0}</div>
                  </div>
                ))}
              </div>

              <div className="rc-cand-actions">
                <span className="rc-badge primary">Current: {drive.currentRound}</span>
                <button type="button" className="rc-btn sm primary" onClick={() => advanceRound(drive)}>
                  Advance Placement Round
                </button>
              </div>
            </article>
          ))}
          </div>
          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
              <span className="muted" style={{ fontSize: 12.5 }}>Page {safePage} of {totalPages} ({filteredDrives.length} drives)</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="rc-btn sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</button>
                <button type="button" className="rc-btn sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
