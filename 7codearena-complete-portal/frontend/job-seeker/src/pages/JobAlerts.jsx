import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../utils/api.js'
import { RIcon } from '../components/recruiter/RecruiterIcons.jsx'

export default function JobAlerts() {
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')
  const [error, setError] = useState('')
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
    try {
      const data = await api.getJobAlerts()
      if (Array.isArray(data)) setAlerts(data)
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

  const handleCreate = async (e) => {
    e.preventDefault()
    setError('')
    try {
      const created = await api.createJobAlert({
        ...form,
        minSalary: Number(form.minSalary) || 0
      })
      setAlerts(prev => [created, ...prev])
      setToast(`Job Alert "${created.title}" created (${created.matchingCount || 0} matching jobs right now).`)
      setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setError(err.message || 'Failed to create alert.')
    }
  }

  const toggleActive = async (alert) => {
    const nextActive = !alert.active
    setAlerts(prev => prev.map(a => (a.id === alert.id ? { ...a, active: nextActive } : a)))
    try {
      await api.updateJobAlert(alert.id, { active: nextActive })
    } catch {}
  }

  const handleDelete = async (id) => {
    setAlerts(prev => prev.filter(a => a.id !== id))
    try {
      await api.deleteJobAlert(id)
    } catch {}
  }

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
          <h2 className="rc-card-title">Create New Job Alert</h2>
          <form onSubmit={handleCreate} className="form">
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
            <div className="wide" style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="rc-btn primary">Create Job Alert</button>
            </div>
          </form>
        </section>

        <section className="rc-card">
          <div className="rc-card-head">
            <h2 className="rc-card-title">Your Active Alerts ({alerts.length})</h2>
          </div>

          {loading ? (
            <p className="muted">Loading alerts...</p>
          ) : alerts.length === 0 ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#667085', fontSize: 13 }}>
              No job alerts saved yet. Create one on the left or click &quot;Save Search as Alert&quot; from Find Jobs.
            </div>
          ) : (
            <div className="rc-cand-list">
              {alerts.map(a => (
                <article key={a.id} className="rc-cand-card">
                  <div className="rc-cand-top">
                    <div>
                      <strong style={{ fontSize: 14 }}>{a.title}</strong>
                      <div style={{ fontSize: 12, color: '#667085', marginTop: 2 }}>
                        {[a.keyword && `"${a.keyword}"`, a.location || 'Any location', a.jobType, a.workMode].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span className={`rc-badge ${a.active ? 'ok' : ''}`}>{a.active ? 'Active' : 'Paused'}</span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <span className="rc-badge info">{a.matchingCount || 0} matching jobs</span>
                    <span className="rc-badge primary">{a.frequency}</span>
                    {(a.channels || []).map(ch => <span key={ch} className="rc-skill-chip">{ch}</span>)}
                  </div>
                  <div className="rc-cand-actions">
                    <Link to={`/jobs?q=${encodeURIComponent(a.keyword || '')}`} className="rc-btn sm">
                      View Matches
                    </Link>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="rc-btn sm" onClick={() => toggleActive(a)}>
                        {a.active ? 'Pause' : 'Resume'}
                      </button>
                      <button type="button" className="rc-btn sm danger" onClick={() => handleDelete(a.id)}>
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
