import { useState, useEffect } from 'react'
import { Card, Tabs, Table, Badge, Btn, Modal, PageHead } from '../../components/ui.jsx'
import { JOBS, tone } from '../../recruiterData.js'
import { api } from '../../api.js'

const TABS = ['All', 'Active', 'Draft', 'Expired', 'Closed', 'Paused']

export default function ManageJobs() {
  const [tab, setTab] = useState('All')
  const [jobs, setJobs] = useState(JOBS)
  const [codeModalJob, setCodeModalJob] = useState(null)
  const [codes, setCodes] = useState([])
  const [qty, setQty] = useState(5)
  const [notes, setNotes] = useState('')
  const [codeMsg, setCodeMsg] = useState('')
  const [analyticsJob, setAnalyticsJob] = useState(null)

  const loadJobs = async () => {
    try {
      const data = await api.getJobs()
      if (Array.isArray(data)) setJobs(data)
    } catch (err) {
      console.warn('ManageJobs load error:', err)
    }
  }

  useEffect(() => {
    loadJobs()
  }, [])

  const toggleStatus = async (j) => {
    const isCurrentlyOpen = j.status === 'Active' || j.status === 'Open'
    const nextStatus = isCurrentlyOpen ? 'Closed' : 'Active'
    try {
      if (isCurrentlyOpen) {
        await api.closeJobMain(j.id).catch(() => api.updateJob(j.id, { status: 'Closed', isActive: false }))
      } else {
        await api.openJobMain(j.id).catch(() => api.updateJob(j.id, { status: 'Active', isActive: true }))
      }
      setJobs(prev => prev.map(item => item.id === j.id ? { ...item, status: nextStatus, isActive: !isCurrentlyOpen } : item))
    } catch (err) {
      console.error('Update job status error:', err)
    }
  }

  const extendJob = async (j) => {
    const nextDeadline = '31 Dec 2026'
    try {
      await api.updateJob(j.id, { deadline: nextDeadline, status: 'Active', isActive: true })
      setJobs(prev => prev.map(item => item.id === j.id ? { ...item, deadline: nextDeadline, status: 'Active', isActive: true } : item))
    } catch (err) {
      console.error('Extend job error:', err)
    }
  }

  const openCodesModal = async (j) => {
    setCodeModalJob(j)
    setCodeMsg('')
    try {
      const res = await api.getJobEligibilityCodes(j.id)
      setCodes(res?.codes || [])
    } catch {
      setCodes([])
    }
  }

  const handleGenerateCodes = async () => {
    if (!codeModalJob) return
    setCodeMsg('')
    try {
      const res = await api.generateEligibilityCodes({ jobId: codeModalJob.id, quantity: qty, notes })
      setCodes(prev => [...(res?.codes || []), ...prev])
      setCodeMsg(res?.message || 'Generated eligibility codes.')
    } catch (err) {
      setCodeMsg(err.message || 'Sign in as an approved recruiter/admin to generate codes.')
    }
  }

  const handleToggleCode = async (c) => {
    const codeId = c.id || c._id
    try {
      if (c.status === 'REVOKED') {
        await api.activateEligibilityCode(codeId)
        setCodes(prev => prev.map(x => (x.id || x._id) === codeId ? { ...x, status: 'ACTIVE', isActive: true } : x))
      } else {
        await api.revokeEligibilityCode(codeId)
        setCodes(prev => prev.map(x => (x.id || x._id) === codeId ? { ...x, status: 'REVOKED', isActive: false } : x))
      }
    } catch (err) {
      setCodeMsg(err.message || 'Could not update code')
    }
  }

  const openAnalytics = async (j) => {
    try {
      const res = await api.getJobAnalytics(j.id)
      setAnalyticsJob(res?.analytics || { title: j.title, views: j.views || 0, totalApplications: j.apps || 0, byStatus: {} })
    } catch {
      setAnalyticsJob({ title: j.title, views: j.views || 0, totalApplications: j.apps || 0, byStatus: {} })
    }
  }

  const rows = jobs.filter((j) => tab === 'All' || j.status === tab).map((j) => [
    <b key={j.id}>{j.title}</b>,
    j.dept || j.category,
    j.type || j.employmentType,
    j.apps || j.totalApplications || 0,
    j.deadline,
    <Badge key={'b-' + j.id} tone={tone[j.status] || 'ok'}>{j.status}</Badge>,
    <div key={'a-' + j.id} className="row wrap" style={{ gap: 6 }}>
      <Btn v="sm" onClick={() => toggleStatus(j)}>
        {j.status === 'Active' || j.status === 'Open' ? 'Close' : 'Open'}
      </Btn>
      <Btn v="sm" onClick={() => extendJob(j)}>Extend</Btn>
      <Btn v="sm" onClick={() => openCodesModal(j)}>Codes</Btn>
      <Btn v="sm" onClick={() => openAnalytics(j)}>Stats</Btn>
    </div>
  ])

  return (
    <>
      <PageHead title="Manage jobs" sub="Control job open/close states, eligibility codes, and analytics" />
      <Card>
        <Tabs items={TABS} value={tab} onChange={setTab} />
        {rows.length ? (
          <Table cols={['Job', 'Department', 'Type', 'Applicants', 'Deadline', 'Status', 'Actions']} rows={rows} />
        ) : (
          <p className="empty">No {tab.toLowerCase()} jobs yet. Post a job to get started.</p>
        )}
      </Card>

      {codeModalJob && (
        <Modal title={`Eligibility Codes · ${codeModalJob.title}`} onClose={() => setCodeModalJob(null)}>
          <div className="stack" style={{ gap: 12 }}>
            <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
              <input
                type="number"
                min="1"
                max="50"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value) || 1)}
                style={{ width: 70 }}
                aria-label="Quantity"
              />
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Batch note (e.g. Campus Drive)"
                style={{ flex: 1 }}
              />
              <Btn v="primary sm" onClick={handleGenerateCodes}>Generate Codes</Btn>
            </div>
            {codeMsg && <p className="toast" role="status">{codeMsg}</p>}
            {codes.length === 0 ? (
              <p className="muted">No eligibility codes generated for this job yet.</p>
            ) : (
              <div className="stack" style={{ maxHeight: 280, overflowY: 'auto', gap: 6 }}>
                {codes.map((c) => {
                  const cid = c.id || c._id
                  return (
                    <div key={cid} className="li" style={{ justifyContent: 'space-between' }}>
                      <div>
                        <code>{c.code}</code>
                        {c.notes && <span className="muted"> · {c.notes}</span>}
                      </div>
                      <div className="row" style={{ gap: 8 }}>
                        <Badge tone={c.status === 'ACTIVE' ? 'ok' : c.status === 'USED' ? 'info' : 'warn'}>{c.status}</Badge>
                        {c.status !== 'USED' && (
                          <Btn v="sm" onClick={() => handleToggleCode(c)}>
                            {c.status === 'REVOKED' ? 'Activate' : 'Revoke'}
                          </Btn>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </Modal>
      )}

      {analyticsJob && (
        <Modal title={`Job Analytics · ${analyticsJob.title}`} onClose={() => setAnalyticsJob(null)}>
          <div className="stack" style={{ gap: 10 }}>
            <p><strong>Total Views:</strong> {analyticsJob.views ?? 0}</p>
            <p><strong>Total Applications:</strong> {analyticsJob.totalApplications ?? 0}</p>
            {analyticsJob.conversionRate !== undefined && (
              <p><strong>Conversion Rate:</strong> {analyticsJob.conversionRate}%</p>
            )}
            <div className="row wrap" style={{ gap: 8 }}>
              {Object.entries(analyticsJob.byStatus || {}).map(([st, count]) => (
                <Badge key={st}>{st}: {count}</Badge>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
