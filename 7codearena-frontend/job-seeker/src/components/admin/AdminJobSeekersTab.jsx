import { useState, useEffect, useCallback } from 'react'
import { Card, Table, Badge, Btn, Modal, Avatar } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { AdminPagination, maskAadhaarClient, statusTone } from './AdminControls.jsx'

export default function AdminJobSeekersTab({ onNotify, onRequestConfirm, onRefreshDashboard, canDelete = false }) {
  const [jobSeekers, setJobSeekers] = useState([])
  const [reports, setReports] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [reportedOnly, setReportedOnly] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedCandidate, setSelectedCandidate] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [seekersRes, reportsRes] = await Promise.allSettled([
        api.getAdminJobSeekers({ page, limit: 8, search, status: statusFilter, reportedOnly: reportedOnly ? 'true' : '' }),
        api.getJobReports()
      ])

      if (seekersRes.status === 'fulfilled') {
        setJobSeekers(seekersRes.value.jobSeekers || [])
        setTotal(seekersRes.value.total || 0)
        setTotalPages(seekersRes.value.totalPages || 1)
      } else {
        throw seekersRes.reason
      }

      if (reportsRes.status === 'fulfilled' && Array.isArray(reportsRes.value)) {
        setReports(reportsRes.value)
      }
    } catch (err) {
      setError(err.message || 'Failed to load job seekers')
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter, reportedOnly])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleAccountStatus = (seeker, nextStatus, confirmDestructive = false) => {
    const uid = seeker.uid || seeker._id
    const execute = async () => {
      try {
        await api.updateUserStatus(uid, nextStatus)
        onNotify(`Candidate ${seeker.name} updated to "${nextStatus}".`)
        loadData()
        onRefreshDashboard?.()
      } catch (err) {
        onNotify(`Error: ${err.message}`)
      }
    }

    if (confirmDestructive) {
      onRequestConfirm({
        title: 'Suspend Candidate Account',
        message: `Suspend "${seeker.name}" (${seeker.email})? They will be blocked from signing in or applying.`,
        tone: 'danger',
        confirmLabel: 'Suspend Candidate',
        onConfirm: execute
      })
    } else {
      execute()
    }
  }

  const handleDeleteCandidate = (seeker) => {
    const uid = seeker.uid || seeker._id
    onRequestConfirm({
      title: 'Delete Candidate Account',
      message: `Permanently delete candidate account "${seeker.email}"? This action cannot be undone.`,
      tone: 'danger',
      confirmLabel: 'Delete Account',
      onConfirm: async () => {
        try {
          await api.deleteAdminUser(uid)
          onNotify(`Deleted account ${seeker.email}`)
          loadData()
          onRefreshDashboard?.()
        } catch (err) {
          onNotify(`Error: ${err.message}`)
        }
      }
    })
  }

  const handleModerateReport = async (reportId, nextStatus) => {
    try {
      await api.updateJobReportStatus(reportId, { status: nextStatus })
      onNotify(`Report marked as "${nextStatus}".`)
      loadData()
      onRefreshDashboard?.()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    }
  }

  return (
    <div className="stack" style={{ marginTop: 12, gap: 16 }}>
      <div>
        <div className="row" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            placeholder="Search candidate name, email, college, skills..."
            style={{ flex: 1, minWidth: 'min(220px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          />
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          >
            <option value="All">All Statuses</option>
            <option value="approved">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <label className="row" style={{ gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={reportedOnly}
              onChange={(e) => { setReportedOnly(e.target.checked); setPage(1) }}
            />
            <span>Flagged / Reported Only</span>
          </label>
        </div>

        {error && <p className="toast" role="alert">{error}</p>}

        {loading ? (
          <p className="muted" style={{ padding: 16 }}>Loading registered job seekers...</p>
        ) : jobSeekers.length === 0 ? (
          <p className="empty">No registered candidates match your filter.</p>
        ) : (
          <Table
            cols={['Candidate', 'Academic / Role', 'Activity', 'Account Status', 'Actions']}
            rows={jobSeekers.map((seeker) => {
              const uid = seeker.uid || seeker._id
              return [
                <div key={`u-${uid}`} className="row" style={{ gap: 10, alignItems: 'center' }}>
                  <Avatar name={seeker.name || 'Candidate'} />
                  <div>
                    <b>{seeker.name}</b>
                    <div className="muted" style={{ fontSize: 11.5 }}>{seeker.email}</div>
                    {seeker.isReported && <Badge tone="bad">Reported / Flagged</Badge>}
                  </div>
                </div>,
                <div key={`edu-${uid}`} style={{ fontSize: 12 }}>
                  <div>{seeker.work || seeker.candidateProfile?.role || 'Software Engineer'}</div>
                  <span className="muted">{seeker.candidateProfile?.college || seeker.location || '—'}</span>
                </div>,
                <span key={`actv-${uid}`} style={{ fontSize: 12 }}>
                  {seeker.applicationsCount || 0} apps · {seeker.flaggedApplicationsCount || 0} flagged
                </span>,
                <Badge key={`st-${uid}`} tone={statusTone(seeker.status)}>{seeker.status || 'approved'}</Badge>,
                <div key={`btn-${uid}`} className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <Btn v="sm" onClick={() => setSelectedCandidate(seeker)}>Profile</Btn>
                  {seeker.status !== 'suspended' ? (
                    <Btn v="sm danger" onClick={() => handleAccountStatus(seeker, 'suspended', true)}>Suspend</Btn>
                  ) : (
                    <Btn v="sm primary" onClick={() => handleAccountStatus(seeker, 'approved')}>Reactivate</Btn>
                  )}
                  <Btn
                    v="sm danger"
                    disabled={!canDelete}
                    title={!canDelete ? 'Super Admin access required to delete accounts' : 'Delete account permanently'}
                    onClick={() => canDelete && handleDeleteCandidate(seeker)}
                  >
                    Delete
                  </Btn>
                </div>
              ]
            })}
          />
        )}

        <AdminPagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>

      <Card title={`Community & Scam Job Reports (${reports.length})`}>
        {reports.length === 0 ? (
          <p className="empty">No reported jobs or scam alerts submitted by candidates.</p>
        ) : (
          <Table
            cols={['Reported Job', 'Reason & Details', 'Status', 'Moderation']}
            rows={reports.map((report) => [
              <div key={`rj-${report.id}`}>
                <b>{report.jobTitle || `Job #${report.jobId}`}</b>
                <div className="muted" style={{ fontSize: 11.5 }}>{report.company || 'Employer'}</div>
              </div>,
              <div key={`rr-${report.id}`} style={{ fontSize: 12 }}>
                <b>{report.reason}</b>
                <div className="muted">{report.details || '—'}</div>
              </div>,
              <Badge key={`rs-${report.id}`} tone={statusTone(report.status || 'Under Review')}>{report.status || 'Under Review'}</Badge>,
              <div key={`ra-${report.id}`} className="row" style={{ gap: 6 }}>
                {report.status !== 'Resolved' && (
                  <Btn v="sm primary" onClick={() => handleModerateReport(report.id, 'Resolved')}>Resolve</Btn>
                )}
                {report.status !== 'Dismissed' && (
                  <Btn v="sm" onClick={() => handleModerateReport(report.id, 'Dismissed')}>Dismiss</Btn>
                )}
              </div>
            ])}
          />
        )}
      </Card>

      {selectedCandidate && (
        <Modal title={`Candidate Profile · ${selectedCandidate.name}`} onClose={() => setSelectedCandidate(null)}>
          <div className="stack" style={{ gap: 10 }}>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Email</span>
              <b>{selectedCandidate.email}</b>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Status</span>
              <Badge tone={statusTone(selectedCandidate.status)}>{selectedCandidate.status}</Badge>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Education / College</span>
              <b>{selectedCandidate.candidateProfile?.college || selectedCandidate.education || '—'}</b>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Total Applications</span>
              <b>{selectedCandidate.applicationsCount || 0}</b>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Battle Arena Level</span>
              <b>Level {selectedCandidate.battleArenaLevel || selectedCandidate.level || 1}</b>
            </div>
            {(selectedCandidate.aadhaarMasked || selectedCandidate.aadhaarNumber) && (
              <div className="li" style={{ justifyContent: 'space-between' }}>
                <span className="muted">Aadhaar (Masked)</span>
                <Badge tone="ok">{maskAadhaarClient(selectedCandidate.aadhaarMasked || selectedCandidate.aadhaarNumber)}</Badge>
              </div>
            )}
            {Array.isArray(selectedCandidate.skills) && selectedCandidate.skills.length > 0 && (
              <div>
                <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Verified Skills</div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {selectedCandidate.skills.map((skill) => (
                    <Badge key={skill} tone="info">{skill}</Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
