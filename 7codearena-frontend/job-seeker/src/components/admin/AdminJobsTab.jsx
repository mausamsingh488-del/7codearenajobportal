import { useState, useEffect, useCallback } from 'react'
import { Table, Badge, Btn, Field, Modal } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { AdminPagination, statusTone } from './AdminControls.jsx'

export default function AdminJobsTab({ onNotify, onRequestConfirm, onRefreshDashboard }) {
  const [jobs, setJobs] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [sortBy, setSortBy] = useState('latest')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [editingJob, setEditingJob] = useState(null)
  const [rejectingJob, setRejectingJob] = useState(null)
  const [rejectReason, setRejectReason] = useState('')
  const [historyJob, setHistoryJob] = useState(null)
  const [runningSweep, setRunningSweep] = useState(false)

  const loadJobs = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.getAdminJobs({ page, limit: 8, search, status: statusFilter, sort: sortBy })
      setJobs(res.jobs || [])
      setTotal(res.total || 0)
      setTotalPages(res.totalPages || 1)
    } catch (err) {
      setError(err.message || 'Failed to load admin job listings')
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter, sortBy])

  useEffect(() => {
    loadJobs()
  }, [loadJobs])

  const moderate = async (jobId, payload, message) => {
    try {
      await api.moderateAdminJob(jobId, payload)
      onNotify(message)
      loadJobs()
      onRefreshDashboard?.()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    }
  }

  const handleSaveEdit = async (event) => {
    event.preventDefault()
    if (!editingJob) return
    const jobId = editingJob.id ?? editingJob._id
    try {
      await api.updateJobMain(jobId, {
        title: editingJob.title,
        company: editingJob.company,
        loc: editingJob.loc || editingJob.location,
        location: editingJob.loc || editingJob.location,
        category: editingJob.category,
        deadline: editingJob.deadline,
        applicationDeadline: editingJob.deadline,
        pay: editingJob.pay
      })
      setEditingJob(null)
      onNotify('Job updated successfully.')
      loadJobs()
      onRefreshDashboard?.()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    }
  }

  const handleRejectSubmit = async (event) => {
    event.preventDefault()
    if (!rejectingJob) return
    const jobId = rejectingJob.id ?? rejectingJob._id
    await moderate(jobId, { status: 'Rejected', reason: rejectReason || 'Does not meet platform policy' }, 'Job posting rejected.')
    setRejectingJob(null)
    setRejectReason('')
  }

  const handleRunExpirySweep = async () => {
    setRunningSweep(true)
    try {
      const res = await api.runAdminExpirySweep()
      const s = res?.summary || {}
      onNotify(`Expiry check complete: ${s.expiredCount ?? 0} expired, ${s.threeDayRemindersSent ?? 0} reminders sent.`)
      loadJobs()
      onRefreshDashboard?.()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    } finally {
      setRunningSweep(false)
    }
  }

  const handleDeleteJob = (job) => {
    const jobId = job.id ?? job._id
    onRequestConfirm({
      title: 'Delete Job Posting',
      message: `Permanently delete "${job.title}" at ${job.company}? This action cannot be undone.`,
      tone: 'danger',
      confirmLabel: 'Delete Job',
      onConfirm: async () => {
        try {
          await api.deleteJobMain(jobId)
          onNotify('Job deleted successfully.')
          loadJobs()
          onRefreshDashboard?.()
        } catch (err) {
          onNotify(`Error: ${err.message}`)
        }
      }
    })
  }

  return (
    <div style={{ marginTop: 12 }}>
      <div className="row" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <input
          type="search"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          placeholder="Search title, company, skills..."
          style={{ flex: 1, minWidth: 'min(220px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
        />
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
          style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Expiring Soon">Expiring Soon</option>
          <option value="Pending">Pending Approval</option>
          <option value="Paused">Paused</option>
          <option value="Expired">Expired</option>
          <option value="Closed">Closed / Inactive</option>
          <option value="Rejected">Rejected</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => { setSortBy(e.target.value); setPage(1) }}
          style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
        >
          <option value="latest">Sort: Latest</option>
          <option value="oldest">Sort: Oldest</option>
          <option value="popular">Sort: Most Applied</option>
          <option value="views">Sort: Most Viewed</option>
        </select>
        <Btn v="sm" onClick={handleRunExpirySweep} disabled={runningSweep}>
          {runningSweep ? 'Running Check...' : 'Run Expiry Check'}
        </Btn>
      </div>

      {error && <p className="toast" role="alert">{error}</p>}

      {loading ? (
        <p className="muted" style={{ padding: 16 }}>Loading jobs...</p>
      ) : jobs.length === 0 ? (
        <p className="empty">No jobs match the selected filters.</p>
      ) : (
        <Table
          cols={['Job Role', 'Category / Mode', 'Metrics', 'Expiry & Renewals', 'Status', 'Moderation Actions']}
          rows={jobs.map((job) => {
            const jobId = job.id ?? job._id
            const st = job.effectiveStatus || job.status || 'Active'
            const isActive = st === 'Active'
            const isPaused = st === 'Paused'
            const expDisplay = job.expiryDate
              ? String(job.expiryDate).slice(0, 10)
              : (job.deadline || '—')
            const remDays = job.remainingDays
            return [
              <div key={`title-${jobId}`}>
                <b>{job.title}</b>
                <div className="muted" style={{ fontSize: 11.5 }}>{job.company} · {job.loc || job.location}</div>
                {job.rejectionReason && (
                  <div style={{ fontSize: 11, color: '#B42318' }}>Reason: {job.rejectionReason}</div>
                )}
              </div>,
              <div key={`cat-${jobId}`} style={{ fontSize: 12 }}>
                <div>{job.category || 'Engineering'}</div>
                <span className="muted">{job.type || job.employmentType} · {job.mode || job.workMode}</span>
              </div>,
              <span key={`met-${jobId}`} style={{ fontSize: 12 }}>
                {job.apps ?? job.totalApplications ?? 0} apps · {job.views ?? job.totalViews ?? 0} views
              </span>,
              <div key={`dl-${jobId}`} style={{ fontSize: 12 }}>
                <div>{expDisplay} ({job.expiryDurationDays || 30}d)</div>
                {remDays !== null && remDays !== undefined && (
                  <span className="muted" style={{ fontSize: 11 }}>
                    {remDays < 0 ? `Expired ${Math.abs(remDays)}d ago` : `${remDays}d left`}
                  </span>
                )}
                {Number(job.renewalCount || 0) > 0 && (
                  <div><Badge tone="info">Renewed ×{job.renewalCount}</Badge></div>
                )}
              </div>,
              <div key={`st-${jobId}`} className="stack" style={{ gap: 4 }}>
                <Badge tone={statusTone(st)}>{st}</Badge>
                {job.expiringSoon && <Badge tone="warn">Expiring Soon</Badge>}
              </div>,
              <div key={`act-${jobId}`} className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {st !== 'Active' && (
                  <Btn v="sm primary" onClick={() => moderate(jobId, { status: 'Active', isActive: true }, `"${job.title}" approved and activated.`)}>
                    {st === 'Paused' ? 'Resume' : 'Approve'}
                  </Btn>
                )}
                {isActive && (
                  <Btn v="sm" onClick={() => moderate(jobId, { status: 'Paused', isActive: false }, `"${job.title}" paused.`)}>
                    Pause
                  </Btn>
                )}
                {(st === 'Expired' || st === 'Closed') && (
                  <Btn v="sm primary" onClick={async () => {
                    try {
                      await api.renewJob(jobId, { expiryDurationDays: job.expiryDurationDays || 30, notes: 'Admin renewal' })
                      onNotify(`"${job.title}" renewed for ${job.expiryDurationDays || 30} days.`)
                      loadJobs()
                      onRefreshDashboard?.()
                    } catch (err) {
                      onNotify(`Error: ${err.message}`)
                    }
                  }}>
                    Renew
                  </Btn>
                )}
                {st !== 'Rejected' && (
                  <Btn v="sm" onClick={() => { setRejectingJob(job); setRejectReason(job.rejectionReason || '') }}>
                    Reject
                  </Btn>
                )}
                {!isPaused && (
                  <Btn
                    v="sm"
                    onClick={() =>
                      moderate(
                        jobId,
                        { status: isActive ? 'Closed' : 'Active', isActive: !isActive },
                        `"${job.title}" ${isActive ? 'closed' : 'activated'}.`
                      )
                    }
                  >
                    {isActive ? 'Close' : 'Activate'}
                  </Btn>
                )}
                <Btn v="sm" onClick={() => setHistoryJob(job)}>History</Btn>
                <Btn v="sm" onClick={() => setEditingJob({ ...job })}>Edit</Btn>
                <Btn v="sm danger" onClick={() => handleDeleteJob(job)}>Delete</Btn>
              </div>
            ]
          })}
        />
      )}

      <AdminPagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />

      {editingJob && (
        <Modal title={`Edit Job · ${editingJob.title}`} onClose={() => setEditingJob(null)}>
          <form onSubmit={handleSaveEdit} className="form">
            <Field label="Job Title">
              <input value={editingJob.title || ''} onChange={(e) => setEditingJob({ ...editingJob, title: e.target.value })} required />
            </Field>
            <Field label="Company">
              <input value={editingJob.company || ''} onChange={(e) => setEditingJob({ ...editingJob, company: e.target.value })} required />
            </Field>
            <Field label="Location">
              <input value={editingJob.loc || editingJob.location || ''} onChange={(e) => setEditingJob({ ...editingJob, loc: e.target.value, location: e.target.value })} />
            </Field>
            <Field label="Category">
              <input value={editingJob.category || ''} onChange={(e) => setEditingJob({ ...editingJob, category: e.target.value })} />
            </Field>
            <Field label="Pay / Stipend">
              <input value={editingJob.pay || ''} onChange={(e) => setEditingJob({ ...editingJob, pay: e.target.value })} />
            </Field>
            <Field label="Deadline (YYYY-MM-DD)">
              <input value={editingJob.deadline || ''} onChange={(e) => setEditingJob({ ...editingJob, deadline: e.target.value })} />
            </Field>
            <div className="wide row end" style={{ gap: 8 }}>
              <Btn type="button" onClick={() => setEditingJob(null)}>Cancel</Btn>
              <Btn type="submit" v="primary">Save Changes</Btn>
            </div>
          </form>
        </Modal>
      )}

      {rejectingJob && (
        <Modal title={`Reject Job · ${rejectingJob.title}`} onClose={() => setRejectingJob(null)}>
          <form onSubmit={handleRejectSubmit} className="stack" style={{ gap: 12 }}>
            <Field label="Rejection Reason (recorded in audit logs & shown to recruiter)" wide>
              <textarea
                rows="3"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., Duplicate posting, misleading salary, or unverified company domain."
                required
              />
            </Field>
            <div className="row end" style={{ gap: 8 }}>
              <Btn type="button" onClick={() => setRejectingJob(null)}>Cancel</Btn>
              <Btn type="submit" v="danger">Confirm Rejection</Btn>
            </div>
          </form>
        </Modal>
      )}

      {historyJob && (
        <Modal title={`Expiry & Renewal History · ${historyJob.title}`} onClose={() => setHistoryJob(null)}>
          <div className="stack" style={{ gap: 10 }}>
            <div className="row wrap" style={{ gap: 8 }}>
              <Badge tone={statusTone(historyJob.effectiveStatus || historyJob.status)}>
                Status: {historyJob.effectiveStatus || historyJob.status}
              </Badge>
              <Badge tone="info">Duration: {historyJob.expiryDurationDays || 30} Days</Badge>
              <Badge>Renewals: {historyJob.renewalCount || 0}</Badge>
            </div>
            <div className="muted" style={{ fontSize: 12.5 }}>
              Published: {historyJob.publishedAt ? new Date(historyJob.publishedAt).toUTCString() : 'Not yet published'} ·{' '}
              Expires: {historyJob.expiryDate ? new Date(historyJob.expiryDate).toUTCString() : (historyJob.deadline || '—')}
            </div>
            {(!historyJob.renewalHistory || historyJob.renewalHistory.length === 0) ? (
              <p className="empty">No renewals recorded for this job yet.</p>
            ) : (
              <Table
                cols={['Renewed At (UTC)', 'Duration', 'Transition', 'By', 'New Expiry']}
                rows={historyJob.renewalHistory.map((h, idx) => [
                  h.renewedAt ? new Date(h.renewedAt).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : '—',
                  `${h.durationDays || 30}d`,
                  `${h.previousStatus || '—'} → ${h.nextStatus || 'Active'}`,
                  h.renewedBy || 'Recruiter',
                  h.newExpiryDate ? String(h.newExpiryDate).slice(0, 10) : 'Pending'
                ])}
              />
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
