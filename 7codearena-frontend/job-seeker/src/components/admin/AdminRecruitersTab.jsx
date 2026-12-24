import { useState, useEffect, useCallback } from 'react'
import { Card, Table, Badge, Btn, Modal, Avatar } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { AdminPagination, RoleBadge, statusTone } from './AdminControls.jsx'

export default function AdminRecruitersTab({ onNotify, onRequestConfirm, onRefreshDashboard }) {
  const [recruiters, setRecruiters] = useState([])
  const [pendingCompanies, setPendingCompanies] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedRecruiter, setSelectedRecruiter] = useState(null)

  const loadRecruiters = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [recRes, pendingRes] = await Promise.all([
        api.getAdminRecruiters({ page, limit: 8, search, status: statusFilter }),
        api.getPendingCompanies()
      ])
      setRecruiters(recRes.recruiters || [])
      setTotal(recRes.total || 0)
      setTotalPages(recRes.totalPages || 1)
      setPendingCompanies(pendingRes.pendingCompanies || [])
    } catch (err) {
      setError(err.message || 'Failed to load recruiter accounts')
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter])

  useEffect(() => {
    loadRecruiters()
  }, [loadRecruiters])

  const changeStatus = (recruiter, nextStatus, confirmDestructive = false) => {
    const uid = recruiter.uid || recruiter._id
    const execute = async () => {
      try {
        await api.updateUserStatus(uid, nextStatus)
        onNotify(`Recruiter ${recruiter.companyName || recruiter.name} marked as "${nextStatus}".`)
        loadRecruiters()
        onRefreshDashboard?.()
      } catch (err) {
        onNotify(`Error: ${err.message}`)
      }
    }

    if (confirmDestructive) {
      onRequestConfirm({
        title: nextStatus === 'suspended' ? 'Suspend Recruiter Account' : 'Reject Recruiter Verification',
        message: `Are you sure you want to mark "${recruiter.companyName || recruiter.name}" (${recruiter.email}) as ${nextStatus}?`,
        tone: 'danger',
        confirmLabel: nextStatus === 'suspended' ? 'Suspend Account' : 'Reject Verification',
        onConfirm: execute
      })
    } else {
      execute()
    }
  }

  return (
    <div className="stack" style={{ marginTop: 12, gap: 16 }}>
      {pendingCompanies.length > 0 && (
        <Card title={`Pending Verification Queue (${pendingCompanies.length})`}>
          <div className="stack" style={{ gap: 8 }}>
            {pendingCompanies.map((company) => {
              const uid = company.uid || company._id
              return (
                <div key={uid} className="li" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <b>{company.companyName || company.name}</b>
                      <Badge tone="warn">Pending Verification</Badge>
                    </div>
                    <div className="muted" style={{ fontSize: 12 }}>{company.name} · {company.email}</div>
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <Btn v="sm primary" onClick={() => changeStatus(company, 'approved')}>Verify & Approve</Btn>
                    <Btn v="sm danger" onClick={() => changeStatus(company, 'rejected', true)}>Reject</Btn>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      )}

      <div>
        <div className="row" style={{ gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            placeholder="Search recruiter name, company, email..."
            style={{ flex: 1, minWidth: 'min(220px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          />
          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          >
            <option value="All">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved / Verified</option>
            <option value="rejected">Rejected</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        {error && <p className="toast" role="alert">{error}</p>}

        {loading ? (
          <p className="muted" style={{ padding: 16 }}>Loading recruiters...</p>
        ) : recruiters.length === 0 ? (
          <p className="empty">No recruiter accounts match your filter.</p>
        ) : (
          <Table
            cols={['Recruiter & Company', 'Role', 'Jobs Posted', 'Status', 'Actions']}
            rows={recruiters.map((rec) => {
              const uid = rec.uid || rec._id
              return [
                <div key={`info-${uid}`} className="row" style={{ gap: 10, alignItems: 'center' }}>
                  <Avatar name={rec.companyName || rec.name || 'Recruiter'} />
                  <div>
                    <b>{rec.companyName || rec.name}</b>
                    <div className="muted" style={{ fontSize: 11.5 }}>{rec.name} · {rec.email}</div>
                  </div>
                </div>,
                <RoleBadge key={`role-${uid}`} role={rec.role} />,
                <span key={`jobs-${uid}`} style={{ fontSize: 12 }}>
                  {rec.jobsCount || 0} total ({rec.activeJobsCount || 0} active)
                </span>,
                <Badge key={`st-${uid}`} tone={statusTone(rec.status)}>{rec.status || 'approved'}</Badge>,
                <div key={`act-${uid}`} className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <Btn v="sm" onClick={() => setSelectedRecruiter(rec)}>Profile</Btn>
                  {rec.status !== 'approved' && (
                    <Btn v="sm primary" onClick={() => changeStatus(rec, 'approved')}>
                      {rec.status === 'suspended' ? 'Reactivate' : 'Approve'}
                    </Btn>
                  )}
                  {rec.status === 'pending' && (
                    <Btn v="sm danger" onClick={() => changeStatus(rec, 'rejected', true)}>Reject</Btn>
                  )}
                  {rec.status === 'approved' && (
                    <Btn v="sm danger" onClick={() => changeStatus(rec, 'suspended', true)}>Suspend</Btn>
                  )}
                </div>
              ]
            })}
          />
        )}

        <AdminPagination page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
      </div>

      {selectedRecruiter && (
        <Modal title={`Recruiter Profile · ${selectedRecruiter.companyName || selectedRecruiter.name}`} onClose={() => setSelectedRecruiter(null)}>
          <div className="stack" style={{ gap: 10 }}>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Contact Name</span>
              <b>{selectedRecruiter.name}</b>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Email</span>
              <b>{selectedRecruiter.email}</b>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Company</span>
              <b>{selectedRecruiter.companyName || selectedRecruiter.companyRecord?.name || '—'}</b>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Role & Verification</span>
              <div className="row" style={{ gap: 6 }}>
                <RoleBadge role={selectedRecruiter.role} />
                <Badge tone={statusTone(selectedRecruiter.status)}>{selectedRecruiter.status}</Badge>
              </div>
            </div>
            <div className="li" style={{ justifyContent: 'space-between' }}>
              <span className="muted">Jobs Posted</span>
              <b>{selectedRecruiter.jobsCount || 0} ({selectedRecruiter.activeJobsCount || 0} active)</b>
            </div>
            {selectedRecruiter.companyRecord?.website && (
              <div className="li" style={{ justifyContent: 'space-between' }}>
                <span className="muted">Website</span>
                <span>{selectedRecruiter.companyRecord.website}</span>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
