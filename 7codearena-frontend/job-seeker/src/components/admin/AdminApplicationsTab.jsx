import { useState, useEffect, useCallback } from 'react'
import { Table, Badge, Btn, Field, Modal } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { AdminPagination, maskAadhaarClient, statusTone } from './AdminControls.jsx'

const STATUS_OPTIONS = [
  'Applied',
  'Under Review',
  'Screening',
  'Shortlisted',
  'Assessment',
  'Interview',
  'Interview Scheduled',
  'Selected',
  'Hired',
  'Rejected'
]

export default function AdminApplicationsTab({ onNotify, onRequestConfirm, onRefreshDashboard }) {
  const [applications, setApplications] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [reportedOnly, setReportedOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [selectedApp, setSelectedApp] = useState(null)
  const [flaggingApp, setFlaggingApp] = useState(null)
  const [flagReason, setFlagReason] = useState('')

  const loadApplications = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await api.getAdminApplications({
        page,
        limit: 8,
        search,
        status: statusFilter,
        reported: reportedOnly ? 'true' : ''
      })
      setApplications(res.applications || [])
      setTotal(res.total || 0)
      setTotalPages(res.totalPages || 1)
    } catch (err) {
      setError(err.message || 'Failed to load applications')
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter, reportedOnly])

  useEffect(() => {
    loadApplications()
  }, [loadApplications])

  const handleStatusChange = async (applicationId, newStatus) => {
    try {
      await api.updateJobApplicationStatus(applicationId, newStatus, { override: true })
      onNotify(`Application updated to "${newStatus}".`)
      loadApplications()
      onRefreshDashboard?.()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    }
  }

  const handleToggleFlag = async (appItem, reported, reason = '') => {
    const appId = appItem.id ?? appItem._id
    try {
      await api.moderateAdminApplication(appId, { reported, flaggedReason: reason })
      onNotify(reported ? 'Application flagged as suspicious.' : 'Suspicious flag cleared.')
      setFlaggingApp(null)
      setFlagReason('')
      loadApplications()
      onRefreshDashboard?.()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    }
  }

  const handleDeleteApp = (appItem) => {
    const appId = appItem.id ?? appItem._id
    onRequestConfirm({
      title: 'Delete Application',
      message: `Remove application ${appId} from ${appItem.fullName || appItem.candidateName}?`,
      tone: 'danger',
      confirmLabel: 'Delete Application',
      onConfirm: async () => {
        try {
          await api.deleteAdminApplication(appId)
          onNotify(`Application ${appId} removed.`)
          loadApplications()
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
          placeholder="Search applicant name, email, role, company, ID..."
          style={{ flex: 1, minWidth: 'min(220px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
        />
        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
          style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
        >
          <option value="All">All Statuses</option>
          {STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
        <label className="row" style={{ gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={reportedOnly}
            onChange={(e) => { setReportedOnly(e.target.checked); setPage(1) }}
          />
          <span>Reported / Suspicious Only</span>
        </label>
      </div>

      {error && <p className="toast" role="alert">{error}</p>}

      {loading ? (
        <p className="muted" style={{ padding: 16 }}>Loading applications...</p>
      ) : applications.length === 0 ? (
        <p className="empty">No applications found matching the filter.</p>
      ) : (
        <Table
          cols={['Applicant', 'Job & Company', 'Status', 'Moderation Actions']}
          rows={applications.map((app) => {
            const appId = app.id ?? app._id
            return [
              <div key={`ap-${appId}`}>
                <b>{app.fullName || app.candidateName || 'Candidate'}</b>
                <div className="muted" style={{ fontSize: 11.5 }}>
                  {app.email || app.candidateEmail} · {app.id}
                </div>
                {app.reported && (
                  <div style={{ marginTop: 4 }}>
                    <Badge tone="bad">Suspicious{app.flaggedReason ? `: ${app.flaggedReason}` : ''}</Badge>
                  </div>
                )}
              </div>,
              <div key={`job-${appId}`} style={{ fontSize: 12 }}>
                <b>{app.role || `Job #${app.jobId}`}</b>
                <div className="muted">{app.company || 'Employer'} · {app.applied || 'Recent'}</div>
              </div>,
              <div key={`st-${appId}`} className="row" style={{ gap: 6 }}>
                <Badge tone={statusTone(app.status)}>{app.status || 'Applied'}</Badge>
                <select
                  aria-label={`Change status for ${appId}`}
                  value={app.status || 'Applied'}
                  onChange={(e) => handleStatusChange(appId, e.target.value)}
                  style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid #D0D5DD', fontSize: 11.5 }}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>,
              <div key={`act-${appId}`} className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <Btn v="sm" onClick={() => setSelectedApp(app)}>Details</Btn>
                {app.reported ? (
                  <Btn v="sm primary" onClick={() => handleToggleFlag(app, false, '')}>Clear Flag</Btn>
                ) : (
                  <Btn v="sm" onClick={() => { setFlaggingApp(app); setFlagReason('') }}>Flag</Btn>
                )}
                <Btn v="sm danger" onClick={() => handleDeleteApp(app)}>Delete</Btn>
              </div>
            ]
          })}
        />
      )}

      <AdminPagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />

      {selectedApp && (
        <Modal title={`Application · ${selectedApp.id || ''}`} onClose={() => setSelectedApp(null)}>
          <div className="stack" style={{ gap: 10 }}>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Candidate</span>
              <b>{selectedApp.fullName || selectedApp.candidateName} ({selectedApp.email || selectedApp.candidateEmail})</b>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Applied Role</span>
              <b>{selectedApp.role} · {selectedApp.company}</b>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Academic Info</span>
              <span>{selectedApp.college || '—'} {selectedApp.cgpa ? `· CGPA ${selectedApp.cgpa}` : ''}</span>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Resume</span>
              <span>{selectedApp.resume || 'Master_Resume.pdf'}</span>
            </div>
            {(selectedApp.hasAadhaar || selectedApp.aadhaarMasked || selectedApp.aadhaarNumber) && (
              <div className="li" style={{ justifyContent: 'space-between' }}>
                <span className="muted">Aadhaar Verification (Masked)</span>
                <Badge tone="ok">{maskAadhaarClient(selectedApp.aadhaarMasked || selectedApp.aadhaarNumber)}</Badge>
              </div>
            )}
            {selectedApp.coverNote && (
              <div>
                <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Cover Letter / Note</div>
                <p style={{ background: '#F9FAFB', padding: 10, borderRadius: 8, fontSize: 12.5 }}>{selectedApp.coverNote}</p>
              </div>
            )}
          </div>
        </Modal>
      )}

      {flaggingApp && (
        <Modal title={`Flag Suspicious Application · ${flaggingApp.id}`} onClose={() => setFlaggingApp(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleToggleFlag(flaggingApp, true, flagReason || 'Flagged for manual review')
            }}
            className="stack"
            style={{ gap: 12 }}
          >
            <Field label="Reason for Flagging" wide>
              <textarea
                rows="3"
                value={flagReason}
                onChange={(e) => setFlagReason(e.target.value)}
                placeholder="e.g., Duplicate identity, spam attachments, or invalid eligibility code."
                required
              />
            </Field>
            <div className="row end" style={{ gap: 8 }}>
              <Btn type="button" onClick={() => setFlaggingApp(null)}>Cancel</Btn>
              <Btn type="submit" v="danger">Flag Application</Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
