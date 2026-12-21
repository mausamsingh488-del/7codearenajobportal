import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../utils/api.js'
import { RIcon } from '../components/recruiter/RecruiterIcons.jsx'

export default function JobAlerts() {
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const [searchQ, setSearchQ] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [freqFilter, setFreqFilter] = useState('all')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 6
  const EMPTY_FORM = {
    title: '',
    keyword: '',
    location: '',
    jobType: 'All',
    workMode: 'All',
    minSalary: '0',
    frequency: 'daily',
    channels: ['Email', 'In-App']
  }
  const [form, setForm] = useState({
    title: 'React & Full Stack Openings',
    keyword: 'React',
    location: '',
    jobType: 'All',
    workMode: 'All',
    minSalary: '0',
    frequency: 'daily',
    channels: ['Email', 'In-App']
  })

  const loadAlerts = async () => {
    if (!api.getAuthToken?.()) {
      setLoading(false)
      setAlerts([])
      return
    }
    try {
      const data = await api.getJobAlerts({ page: 1, limit: 100 })
      const list = Array.isArray(data) ? data : (data?.jobAlerts || [])
      setAlerts(list)
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load job alerts.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAlerts()
  }, [])

  const toggleChannel = (ch) => {
    setForm(prev => ({
      ...prev,
      channels: prev.channels.includes(ch)
        ? prev.channels.filter(c => c !== ch)
        : [...prev.channels, ch]
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!api.getAuthToken?.()) {
      setError('Please sign in to create or edit job alerts.')
      return
    }
    if (!String(form.title || '').trim()) {
      setError('Alert name is required.')
      return
    }
    try {
      if (editingId) {
        const updated = await api.updateJobAlert(editingId, {
          ...form,
          minSalary: Number(form.minSalary) || 0
        })
        setAlerts(prev => prev.map(a => (a.id === editingId ? { ...a, ...updated } : a)))
        setToast(`Job Alert "${updated.title || form.title}" updated.`)
        setEditingId(null)
        setForm({
          title: 'React & Full Stack Openings',
          keyword: 'React',
          location: '',
          jobType: 'All',
          workMode: 'All',
          minSalary: '0',
          frequency: 'daily',
          channels: ['Email', 'In-App']
        })
      } else {
        const created = await api.createJobAlert({
          ...form,
          minSalary: Number(form.minSalary) || 0
        })
        setAlerts(prev => [created, ...prev])
        setToast(`Job Alert "${created.title}" created (${created.matchedCount ?? created.matchingCount ?? 0} matching jobs right now).`)
      }
      setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setError(err.message || 'Failed to save alert.')
    }
  }

  const startEdit = (alert) => {
    setEditingId(alert.id)
    setForm({
      title: alert.title || '',
      keyword: alert.keyword || '',
      location: alert.location || '',
      jobType: alert.jobType || 'All',
      workMode: alert.workMode || 'All',
      minSalary: String(alert.minSalary || 0),
      frequency: alert.frequency || 'daily',
      channels: Array.isArray(alert.channels) ? alert.channels : ['Email', 'In-App']
    })
  }

  const toggleActive = async (alert) => {
    setError('')
    const prevAlerts = alerts
    const nextActive = !alert.active
    setAlerts(prev => prev.map(a => (a.id === alert.id ? { ...a, active: nextActive } : a)))
    try {
      await api.updateJobAlert(alert.id, { active: nextActive })
    } catch (err) {
      setAlerts(prevAlerts)
      setError(err.message || 'Failed to update alert status.')
    }
  }

  const handleDelete = async (id) => {
    setError('')
    const prevAlerts = alerts
    setAlerts(prev => prev.filter(a => a.id !== id))
    try {
      await api.deleteJobAlert(id)
    } catch (err) {
      setAlerts(prevAlerts)
      setError(err.message || 'Failed to delete alert.')
    }
  }

  const filteredAlerts = alerts.filter(a => {
    const q = searchQ.trim().toLowerCase()
    if (q && !`${a.title || ''} ${a.keyword || ''} ${a.location || ''}`.toLowerCase().includes(q)) return false
    if (statusFilter === 'active' && a.active === false) return false
    if (statusFilter === 'paused' && a.active !== false) return false
    if (freqFilter !== 'all' && String(a.frequency || 'daily') !== freqFilter) return false
    return true
  })
  const totalPages = Math.max(1, Math.ceil(filteredAlerts.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedAlerts = filteredAlerts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="rc-welcome">
        <div>
          <span className="rc-welcome-eyebrow"><RIcon name="bell" size={12} /> Automated Notifications</span>
          <h1>Job &amp; Internship Alerts</h1>
          <p>Get notified instantly, daily, or weekly whenever matching jobs or internships go live on 7CodeArena.</p>
        </div>
        <Link to="/jobs" className="rc-btn primary">Browse Live Jobs</Link>
      </div>

      {toast && <div className="rc-badge ok" role="status" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>{toast}</div>}
      {error && <div className="rc-badge bad" role="alert" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>{error}</div>}

      <div className="rc-grid-main">
        <section className="rc-card">
          <h2 className="rc-card-title">{editingId ? 'Edit Job Alert' : 'Create New Job Alert'}</h2>
          <form onSubmit={handleSubmit} className="form">
            <label className="field">
              <span>Alert Name</span>
              <input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required />
            </label>
            <label className="field">
              <span>Role or Skill Keyword</span>
              <input value={form.keyword} onChange={e => setForm({ ...form, keyword: e.target.value })} placeholder="e.g. React, Python, Intern" />
            </label>
            <label className="field">
              <span>Preferred City / Location</span>
              <input value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="e.g. Bengaluru, Remote" />
            </label>
            <label className="field">
              <span>Job Type</span>
              <select value={form.jobType} onChange={e => setForm({ ...form, jobType: e.target.value })}>
                <option value="All">All Types</option>
                <option value="Full-time">Full-time</option>
                <option value="Internship">Internship</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
              </select>
            </label>
            <label className="field">
              <span>Work Mode</span>
              <select value={form.workMode} onChange={e => setForm({ ...form, workMode: e.target.value })}>
                <option value="All">Any Mode</option>
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="On-site">On-site</option>
              </select>
            </label>
            <label className="field">
              <span>Alert Frequency</span>
              <select value={form.frequency} onChange={e => setForm({ ...form, frequency: e.target.value })}>
                <option value="instant">Instant</option>
                <option value="daily">Daily Digest</option>
                <option value="weekly">Weekly Summary</option>
              </select>
            </label>
            <div className="wide">
              <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>Delivery Channels</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {['Email', 'In-App', 'Web Push'].map(ch => (
                  <button
                    key={ch}
                    type="button"
                    className={`rc-btn sm ${form.channels.includes(ch) ? 'primary' : ''}`}
                    onClick={() => toggleChannel(ch)}
                  >
                    {form.channels.includes(ch) ? '✓ ' : ''}{ch}
                  </button>
                ))}
              </div>
            </div>
            <div className="wide" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              {editingId && (
                <button
                  type="button"
                  className="rc-btn"
                  onClick={() => {
                    setEditingId(null)
                    setForm(EMPTY_FORM)
                  }}
                >
                  Cancel Edit
                </button>
              )}
              <button type="submit" className="rc-btn primary">{editingId ? 'Save Changes' : 'Create Job Alert'}</button>
            </div>
          </form>
        </section>

        <section className="rc-card">
          <div className="rc-card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h2 className="rc-card-title">Your Alerts ({filteredAlerts.length})</h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <input
                type="search"
                value={searchQ}
                onChange={e => { setSearchQ(e.target.value); setPage(1) }}
                placeholder="Search alerts..."
                aria-label="Search job alerts"
                style={{ padding: '5px 9px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12 }}
              />
              <select
                value={statusFilter}
                onChange={e => { setStatusFilter(e.target.value); setPage(1) }}
                aria-label="Filter alert status"
                style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12 }}
              >
                <option value="all">All Status</option>
                <option value="active">Active</option>
                <option value="paused">Paused</option>
              </select>
              <select
                value={freqFilter}
                onChange={e => { setFreqFilter(e.target.value); setPage(1) }}
                aria-label="Filter alert frequency"
                style={{ padding: '5px 8px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12 }}
              >
                <option value="all">All Frequencies</option>
                <option value="instant">Instant</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
          </div>

          {!api.getAuthToken?.() ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#667085', fontSize: 13 }}>
              Sign in to create and manage your personalized job alerts.
            </div>
          ) : loading ? (
            <p className="muted">Loading alerts...</p>
          ) : filteredAlerts.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#667085', fontSize: 13 }}>
              No matching job alerts found. Create one on the left or click &quot;Save Search as Alert&quot; from Find Jobs.
            </div>
          ) : (
            <>
              <div className="rc-cand-list">
                {pagedAlerts.map(a => (
                  <article key={a.id} className="rc-cand-card">
                    <div className="rc-cand-top">
                      <div>
                        <strong style={{ fontSize: 14 }}>{a.title}</strong>
                        <div style={{ fontSize: 12, color: '#667085', marginTop: 2 }}>
                          {[a.keyword && `"${a.keyword}"`, a.location || 'Any location', a.jobType, a.workMode].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                      <span className={`rc-badge ${a.active !== false ? 'ok' : ''}`}>{a.active !== false ? 'Active' : 'Paused'}</span>
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span className="rc-badge info">{a.matchedCount ?? a.matchingCount ?? 0} matching jobs</span>
                      <span className="rc-badge primary">{a.frequency}</span>
                      {(a.channels || []).map(ch => <span key={ch} className="rc-skill-chip">{ch}</span>)}
                    </div>
                    <div className="rc-cand-actions">
                      <Link to={`/jobs?q=${encodeURIComponent(a.keyword || '')}`} className="rc-btn sm">
                        View Matches
                      </Link>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button type="button" className="rc-btn sm" onClick={() => startEdit(a)}>
                          Edit
                        </button>
                        <button type="button" className="rc-btn sm" onClick={() => toggleActive(a)}>
                          {a.active !== false ? 'Pause' : 'Resume'}
                        </button>
                        <button type="button" className="rc-btn sm danger" onClick={() => handleDelete(a.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, fontSize: 12 }}>
                  <span className="muted">Page {safePage} of {totalPages}</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="rc-btn sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</button>
                    <button type="button" className="rc-btn sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  )
}
