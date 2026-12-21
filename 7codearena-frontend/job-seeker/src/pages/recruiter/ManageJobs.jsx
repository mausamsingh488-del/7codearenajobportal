import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, Tabs, Table, Badge, Btn, Modal, PageHead, Field, Stat } from '../../components/UI.jsx'
import { tone } from '../../utils/recruiterData.js'
import { api, getAuthToken } from '../../utils/api.js'
import {
  EMPLOYMENT_TYPES,
  WORK_MODES,
  EXPERIENCE_LEVELS,
  JOB_CATEGORIES,
  CURRENCIES
} from '../../utils/jobConstants.js'

const TABS = ['All', 'Active', 'Expiring Soon', 'Expired', 'Paused', 'Pending', 'Draft', 'Closed', 'Rejected']

export default function ManageJobs({ basePath = '/recruiter' }) {
  const navigate = useNavigate()
  const [tab, setTab] = useState('All')
  const [search, setSearch] = useState('')
  const [jobs, setJobs] = useState([])
  const [loadingJobs, setLoadingJobs] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [overallAnalytics, setOverallAnalytics] = useState(null)
  const [notice, setNotice] = useState('')
  const [noticeTone, setNoticeTone] = useState('ok')

  // Modals
  const [editJob, setEditJob] = useState(null)
  const [savingEdit, setSavingEdit] = useState(false)
  const [codeModalJob, setCodeModalJob] = useState(null)
  const [codes, setCodes] = useState([])
  const [qty, setQty] = useState(5)
  const [notes, setNotes] = useState('')
  const [codeMsg, setCodeMsg] = useState('')
  const [analyticsJob, setAnalyticsJob] = useState(null)
  const [renewModalJob, setRenewModalJob] = useState(null)
  const [renewDays, setRenewDays] = useState(30)
  const [renewNotes, setRenewNotes] = useState('')
  const [renewing, setRenewing] = useState(false)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 8

  const notify = (msg, msgTone = 'ok') => {
    setNoticeTone(msgTone)
    setNotice(msg)
    setTimeout(() => setNotice(''), 3500)
  }

  const loadJobs = async () => {
    setLoadingJobs(true)
    setLoadError('')
    try {
      if (getAuthToken() && api.getAdminJobsMain) {
        try {
          const res = await api.getAdminJobsMain({ limit: 100 })
          if (res && Array.isArray(res.jobs)) {
            setJobs(res.jobs)
          }
        } catch (err) {
          if (err?.status === 404) {
            const fallback = await api.getJobs({ scope: 'recruiter' })
            if (Array.isArray(fallback)) setJobs(fallback)
          } else {
            throw err
          }
        }
        api.getJobAnalytics().then(a => a?.analytics && setOverallAnalytics(a.analytics)).catch(() => {})
      } else {
        const data = await api.getJobs({ scope: 'recruiter' })
        if (Array.isArray(data)) setJobs(data)
      }
    } catch (err) {
      setLoadError(err.message || 'Could not load company jobs.')
    } finally {
      setLoadingJobs(false)
    }
  }

  useEffect(() => {
    loadJobs()
  }, [])

  const getJobKey = (j) => j.id ?? j._id

  const handleStatusTransition = async (j, targetStatus) => {
    const key = getJobKey(j)
    try {
      const updated = await api.updateJobStatus(key, targetStatus)
      const nextObj = updated?.job || updated
      setJobs(prev => prev.map(item => getJobKey(item) === key ? { ...item, ...nextObj, status: targetStatus } : item))
      notify(`"${j.title}" moved to ${targetStatus}.`)
    } catch (err) {
      notify(err.message || `Could not update status to ${targetStatus}`)
    }
  }

  const handleRenewSubmit = async (e) => {
    e.preventDefault()
    if (!renewModalJob) return
    const key = getJobKey(renewModalJob)
    setRenewing(true)
    try {
      const res = await api.renewJob(key, {
        expiryDurationDays: Number(renewDays) || 30,
        notes: renewNotes.trim()
      })
      const renewedJob = res?.job || res
      setJobs(prev => prev.map(item => getJobKey(item) === key ? { ...item, ...renewedJob } : item))
      setRenewModalJob(null)
      setRenewNotes('')
      notify(`"${renewModalJob.title}" renewed for ${renewDays} days (Status: ${renewedJob.status || 'Active'}).`)
    } catch (err) {
      notify(err.message || 'Could not renew job posting.')
    } finally {
      setRenewing(false)
    }
  }

  const toggleStatus = async (j) => {
    const st = j.effectiveStatus || j.status || (j.isActive === false ? 'Closed' : 'Active')
    const target = st === 'Active' ? 'Closed' : 'Active'
    return handleStatusTransition(j, target)
  }

  const handleDeleteJob = async (j) => {
    const key = getJobKey(j)
    if (!window.confirm(`Permanently delete "${j.title}" (${j.company || '7CodeArena'})?`)) return
    try {
      if (getAuthToken() && api.deleteJobMain) {
        await api.deleteJobMain(key).catch(() => api.deleteJob(key))
      } else {
        await api.deleteJob(key)
      }
      setJobs(prev => prev.filter(item => getJobKey(item) !== key))
      notify(`Deleted job "${j.title}".`)
    } catch (err) {
      notify(err.message || 'Could not delete job')
    }
  }

  const openEditModal = (j) => {
    setEditJob({
      ...j,
      title: j.title || '',
      company: j.company || '7CodeArena',
      companyWebsite: j.companyWebsite || '',
      category: j.category || j.dept || 'Software Development',
      employmentType: j.employmentType || j.type || 'Full-Time',
      workMode: j.workMode || j.mode || 'Remote',
      experienceLevel: j.experienceLevel || j.expLevel || j.exp || 'Fresher',
      location: j.location || j.loc || 'Remote',
      openings: j.openings || 1,
      salaryMin: j.salaryMin || 0,
      salaryMax: j.salaryMax || 0,
      salaryCurrency: j.salaryCurrency || 'INR',
      pay: j.pay || '',
      minimumCGPA: j.minimumCGPA ?? j.cgpa ?? 0,
      minimumBattleArenaLevel: j.minimumBattleArenaLevel ?? 0,
      deadline: (j.deadline || (typeof j.applicationDeadline === 'string' ? j.applicationDeadline.slice(0, 10) : '2026-12-31')),
      description: j.description || j.desc || '',
      skillsText: Array.isArray(j.skills) ? j.skills.join(', ') : '',
      featured: Boolean(j.featured),
      verified: Boolean(j.verified),
      isActive: j.isActive !== false && j.status !== 'Closed'
    })
  }

  const saveEditJob = async (e) => {
    e.preventDefault()
    if (!editJob) return
    if (!editJob.title.trim()) {
      notify('Job title is required.', 'bad')
      return
    }
    const salMin = Number(editJob.salaryMin) || 0
    const salMax = Number(editJob.salaryMax) || 0
    if (salMax > 0 && salMin > salMax) {
      notify('Salary max must be greater than or equal to salary min.', 'bad')
      return
    }
    const key = getJobKey(editJob)
    setSavingEdit(true)
    const preservedStatus = editJob.status && !['Active', 'Closed'].includes(editJob.status)
      ? editJob.status
      : (editJob.isActive ? 'Active' : 'Closed')
    const payload = {
      title: editJob.title.trim(),
      company: editJob.company.trim(),
      companyWebsite: editJob.companyWebsite.trim(),
      category: editJob.category,
      dept: editJob.category,
      employmentType: editJob.employmentType,
      type: editJob.employmentType,
      workMode: editJob.workMode,
      mode: editJob.workMode === 'Onsite' ? 'On-site' : editJob.workMode,
      experienceLevel: editJob.experienceLevel,
      expLevel: editJob.experienceLevel,
      exp: editJob.experienceLevel,
      location: editJob.location.trim(),
      loc: editJob.location.trim(),
      openings: Math.max(1, Number(editJob.openings) || 1),
      salaryMin: salMin,
      salaryMax: salMax,
      salaryCurrency: editJob.salaryCurrency || 'INR',
      pay: editJob.pay,
      minimumCGPA: Number(editJob.minimumCGPA) || 0,
      cgpa: String(editJob.minimumCGPA ?? 0),
      minimumBattleArenaLevel: Number(editJob.minimumBattleArenaLevel) || 0,
      applicationDeadline: editJob.deadline,
      deadline: editJob.deadline,
      description: editJob.description,
      desc: editJob.description,
      skills: editJob.skillsText.split(',').map(s => s.trim()).filter(Boolean),
      featured: Boolean(editJob.featured),
      verified: Boolean(editJob.verified),
      isActive: Boolean(editJob.isActive),
      status: preservedStatus
    }

    try {
      if (getAuthToken() && api.updateJobMain) {
        try {
          await api.updateJobMain(key, payload)
        } catch (err) {
          if (err?.status === 404 && api.updateJob) {
            await api.updateJob(key, payload)
          } else {
            throw err
          }
        }
      } else {
        await api.updateJob(key, payload)
      }
      setJobs(prev => prev.map(item => getJobKey(item) === key ? { ...item, ...payload } : item))
      setEditJob(null)
      notify(`Updated "${payload.title}" successfully.`, 'ok')
    } catch (err) {
      notify(err.message || 'Could not update job', 'bad')
    } finally {
      setSavingEdit(false)
    }
  }

  const openCodesModal = async (j) => {
    setCodeModalJob(j)
    setCodeMsg('')
    try {
      const res = await api.getJobEligibilityCodes(getJobKey(j))
      setCodes(res?.codes || [])
    } catch {
      setCodes([])
    }
  }

  const handleGenerateCodes = async () => {
    if (!codeModalJob) return
    setCodeMsg('')
    try {
      const res = await api.generateEligibilityCodes({ jobId: getJobKey(codeModalJob), quantity: qty, notes })
      setCodes(prev => [...(res?.codes || []), ...prev])
      setCodeMsg(res?.message || 'Generated eligibility codes.')
    } catch (err) {
      setCodeMsg(err.message || 'Sign in as an approved Admin / Recruiter to generate codes.')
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

  const handleDeleteCode = async (c) => {
    const codeId = c.id || c._id
    try {
      await api.deleteEligibilityCode(codeId)
      setCodes(prev => prev.filter(x => (x.id || x._id) !== codeId))
    } catch (err) {
      setCodeMsg(err.message || 'Could not delete code')
    }
  }

  const openAnalytics = async (j) => {
    const key = getJobKey(j)
    try {
      const res = await api.getJobAnalytics(key)
      setAnalyticsJob(res?.analytics || { title: j.title, views: j.views || j.totalViews || 0, totalApplications: j.apps || j.totalApplications || 0, byStatus: {} })
    } catch {
      setAnalyticsJob({ title: j.title, views: j.views || j.totalViews || 0, totalApplications: j.apps || j.totalApplications || 0, byStatus: {} })
    }
  }

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return jobs.filter((j) => {
      const st = j.effectiveStatus || j.status || (j.isActive === false ? 'Closed' : 'Active')
      const matchesTab =
        tab === 'All'
          ? true
          : tab === 'Expiring Soon'
            ? Boolean(j.expiringSoon)
            : st.toLowerCase() === tab.toLowerCase()
      const matchesSearch = !q || `${j.title || ''} ${j.company || ''} ${j.category || j.dept || ''} ${j.location || j.loc || ''}`.toLowerCase().includes(q)
      return matchesTab && matchesSearch
    })
  }, [jobs, tab, search])

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedJobs = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE
    return filteredJobs.slice(start, start + PAGE_SIZE)
  }, [filteredJobs, safePage])

  useEffect(() => {
    setPage(1)
  }, [tab, search])

  const activeCount = jobs.filter(j => (j.effectiveStatus || j.status) === 'Active').length
  const expiringSoonCount = jobs.filter(j => Boolean(j.expiringSoon)).length
  const expiredCount = jobs.filter(j => (j.effectiveStatus || j.status) === 'Expired').length
  const pausedOrClosedCount = jobs.filter(j => ['Paused', 'Closed'].includes(j.effectiveStatus || j.status)).length

  const formatShortDate = (raw) => {
    if (!raw) return '—'
    const d = new Date(raw)
    if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10)
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
  }

  const rows = paginatedJobs.map((j) => {
    const key = getJobKey(j)
    const st = j.effectiveStatus || j.status || (j.isActive === false ? 'Closed' : 'Active')
    const expRaw = j.expiryDate || j.applicationDeadline || j.deadline
    const remDays = j.remainingDays
    const remBadgeTone = remDays === null || remDays === undefined
      ? ''
      : remDays < 0
        ? 'bad'
        : remDays <= 3
          ? 'warn'
          : 'ok'
    const remLabel = remDays === null || remDays === undefined
      ? '—'
      : remDays < 0
        ? `Expired ${Math.abs(remDays)}d ago`
        : remDays === 0
          ? 'Expires today'
          : `${remDays}d left`

    return [
      <div key={'t-' + key}>
        <b>{j.title}</b>
        <div className="muted" style={{ fontSize: 11.5 }}>
          {j.company || '7CodeArena'} · {j.workMode || j.mode || 'Remote'} · {j.location || j.loc || 'Remote'}
        </div>
      </div>,
      <div key={'pub-' + key} style={{ fontSize: 12 }}>
        <div>{formatShortDate(j.publishedAt || j.createdAt)}</div>
        <span className="muted">{j.expiryDurationDays || 30}d cycle</span>
      </div>,
      <div key={'exp-' + key} style={{ fontSize: 12 }}>
        <div>{formatShortDate(expRaw)}</div>
        {Number(j.renewalCount || 0) > 0 && (
          <span className="muted">Renewed ×{j.renewalCount}</span>
        )}
      </div>,
      <Badge key={'rem-' + key} tone={remBadgeTone}>{remLabel}</Badge>,
      <div key={'tr-' + key}>
        <b>{j.apps ?? j.totalApplications ?? 0}</b> apps
        <div className="muted" style={{ fontSize: 11 }}>{j.views ?? j.totalViews ?? 0} views</div>
      </div>,
      <div key={'b-' + key} className="row wrap" style={{ gap: 4 }}>
        <Badge tone={tone[st] || (st === 'Active' ? 'ok' : st === 'Expired' ? 'bad' : 'warn')}>{st}</Badge>
        {j.expiringSoon && <Badge tone="warn">Expiring Soon</Badge>}
      </div>,
      <div key={'a-' + key} className="row wrap" style={{ gap: 5 }}>
        {(st === 'Expired' || st === 'Closed' || j.expiringSoon) && (
          <Btn
            v="sm primary"
            onClick={() => {
              setRenewModalJob(j)
              setRenewDays(j.expiryDurationDays || 30)
              setRenewNotes('')
            }}
          >
            Renew Job
          </Btn>
        )}
        {st === 'Active' && (
          <Btn v="sm" onClick={() => handleStatusTransition(j, 'Paused')}>Pause</Btn>
        )}
        {st === 'Paused' && (
          <Btn v="sm primary" onClick={() => handleStatusTransition(j, 'Active')}>Resume</Btn>
        )}
        {st !== 'Expired' && st !== 'Rejected' && (
          <Btn v="sm" onClick={() => toggleStatus(j)}>{st === 'Active' ? 'Close' : 'Reopen'}</Btn>
        )}
        <Btn v="sm" onClick={() => openEditModal(j)}>Edit</Btn>
        <Btn v="sm" onClick={() => openCodesModal(j)}>Codes</Btn>
        <Btn v="sm" onClick={() => openAnalytics(j)}>Stats</Btn>
        <Btn v="sm danger" onClick={() => handleDeleteJob(j)}>Delete</Btn>
      </div>
    ]
  })

  return (
    <>
      <PageHead title="Job Management & Expiry Control" sub="Manage active, expiring soon, expired, paused and closed jobs, renewals & eligibility codes">
        <Btn onClick={() => navigate(`${basePath}/applicants`)}>Review Applications</Btn>
        <Btn v="primary" onClick={() => navigate(`${basePath}/post-job`)}>+ Create New Job</Btn>
      </PageHead>

      {loadError && <p className="rc-badge warn" role="alert" style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8 }}>{loadError}</p>}
      {notice && <p className={noticeTone === 'bad' ? 'rc-badge bad' : 'toast'} role={noticeTone === 'bad' ? 'alert' : 'status'} style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8 }}>{notice}</p>}

      <div className="grid4" style={{ marginBottom: 14 }}>
        <Stat label="Active Jobs" value={activeCount} note={`${jobs.length} total posted`} tone="ok" />
        <Stat label="Expiring Soon" value={expiringSoonCount} note="Within 5 days" tone={expiringSoonCount ? 'warn' : 'ok'} />
        <Stat label="Expired Jobs" value={expiredCount} note="Ready for renewal" tone={expiredCount ? 'bad' : 'info'} />
        <Stat label="Paused / Closed" value={pausedOrClosedCount} note="Temporarily inactive" />
      </div>

      <Card>
        <div className="row between wrap" style={{ gap: 10, marginBottom: 10 }}>
          <Tabs items={TABS} value={tab} onChange={setTab} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter jobs by title, company, location..."
            style={{ maxWidth: 280 }}
          />
        </div>
        {loadingJobs ? (
          <p className="muted">Loading jobs and expiry schedules...</p>
        ) : rows.length ? (
          <>
            <Table cols={['Job Title & Company', 'Posted', 'Expiry Date', 'Remaining', 'Traction', 'Status', 'Actions']} rows={rows} />
            {totalPages > 1 && (
              <div className="pagination-bar">
                <span className="muted" style={{ fontSize: 12.5 }}>
                  Page <strong>{safePage}</strong> of <strong>{totalPages}</strong> · {filteredJobs.length} matching jobs
                </span>
                <div className="row" style={{ gap: 6 }}>
                  <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Previous</Btn>
                  <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                </div>
              </div>
            )}
          </>
        ) : (
          <p className="empty">No {tab.toLowerCase()} jobs match your filter. Create a new job to get started.</p>
        )}
      </Card>

      {editJob && (
        <Modal title={`Update Job · ${editJob.title}`} onClose={() => setEditJob(null)}>
          <form onSubmit={saveEditJob} className="form" style={{ maxHeight: '72vh', overflowY: 'auto', paddingRight: 4 }}>
            <Field label="Job Title *">
              <input value={editJob.title} onChange={(e) => setEditJob({ ...editJob, title: e.target.value })} required />
            </Field>
            <Field label="Company *">
              <input value={editJob.company} onChange={(e) => setEditJob({ ...editJob, company: e.target.value })} required />
            </Field>
            <Field label="Category">
              <select value={editJob.category} onChange={(e) => setEditJob({ ...editJob, category: e.target.value })}>
                {JOB_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Employment Type">
              <select value={editJob.employmentType} onChange={(e) => setEditJob({ ...editJob, employmentType: e.target.value })}>
                {EMPLOYMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Work Mode">
              <select value={editJob.workMode} onChange={(e) => setEditJob({ ...editJob, workMode: e.target.value })}>
                {WORK_MODES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
            <Field label="Experience Level">
              <select value={editJob.experienceLevel} onChange={(e) => setEditJob({ ...editJob, experienceLevel: e.target.value })}>
                {EXPERIENCE_LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
              </select>
            </Field>
            <Field label="Location">
              <input value={editJob.location} onChange={(e) => setEditJob({ ...editJob, location: e.target.value })} />
            </Field>
            <Field label="Openings">
              <input type="number" min="1" value={editJob.openings} onChange={(e) => setEditJob({ ...editJob, openings: e.target.value })} />
            </Field>
            <Field label="Salary Min">
              <input type="number" min="0" value={editJob.salaryMin} onChange={(e) => setEditJob({ ...editJob, salaryMin: e.target.value })} />
            </Field>
            <Field label="Salary Max">
              <input type="number" min="0" value={editJob.salaryMax} onChange={(e) => setEditJob({ ...editJob, salaryMax: e.target.value })} />
            </Field>
            <Field label="Currency">
              <select value={editJob.salaryCurrency} onChange={(e) => setEditJob({ ...editJob, salaryCurrency: e.target.value })}>
                {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Pay Display Label">
              <input value={editJob.pay} onChange={(e) => setEditJob({ ...editJob, pay: e.target.value })} placeholder="₹6–10 LPA" />
            </Field>
            <Field label="Minimum CGPA">
              <input type="number" step="0.1" min="0" max="10" value={editJob.minimumCGPA} onChange={(e) => setEditJob({ ...editJob, minimumCGPA: e.target.value })} />
            </Field>
            <Field label="Min Battle Arena Level">
              <input type="number" min="0" value={editJob.minimumBattleArenaLevel} onChange={(e) => setEditJob({ ...editJob, minimumBattleArenaLevel: e.target.value })} />
            </Field>
            <Field label="Application Deadline">
              <input type="date" value={editJob.deadline} onChange={(e) => setEditJob({ ...editJob, deadline: e.target.value })} />
            </Field>
            <Field label="Company Website">
              <input value={editJob.companyWebsite} onChange={(e) => setEditJob({ ...editJob, companyWebsite: e.target.value })} />
            </Field>
            <Field label="Skills (comma-separated)" wide>
              <input value={editJob.skillsText} onChange={(e) => setEditJob({ ...editJob, skillsText: e.target.value })} />
            </Field>
            <Field label="Description" wide>
              <textarea rows="3" value={editJob.description} onChange={(e) => setEditJob({ ...editJob, description: e.target.value })} />
            </Field>
            <div className="wide row wrap" style={{ gap: 16 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={editJob.featured} onChange={(e) => setEditJob({ ...editJob, featured: e.target.checked })} /> Featured
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={editJob.verified} onChange={(e) => setEditJob({ ...editJob, verified: e.target.checked })} /> Verified
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={editJob.isActive} onChange={(e) => setEditJob({ ...editJob, isActive: e.target.checked })} /> Active
              </label>
            </div>
            <div className="wide row end" style={{ gap: 8 }}>
              <Btn type="button" onClick={() => setEditJob(null)}>Cancel</Btn>
              <Btn v="primary" type="submit" disabled={savingEdit}>{savingEdit ? 'Saving...' : 'Save Changes'}</Btn>
            </div>
          </form>
        </Modal>
      )}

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
                      <div className="row" style={{ gap: 6 }}>
                        <Badge tone={c.status === 'ACTIVE' ? 'ok' : c.status === 'USED' ? 'info' : 'warn'}>{c.status}</Badge>
                        {c.status !== 'USED' && (
                          <Btn v="sm" onClick={() => handleToggleCode(c)}>
                            {c.status === 'REVOKED' ? 'Activate' : 'Revoke'}
                          </Btn>
                        )}
                        <Btn v="sm danger" onClick={() => handleDeleteCode(c)}>Del</Btn>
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
      {renewModalJob && (
        <Modal title={`Renew Job · ${renewModalJob.title}`} onClose={() => setRenewModalJob(null)}>
          <form onSubmit={handleRenewSubmit} className="stack" style={{ gap: 14 }}>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              Renewing preserves all job details and existing {renewModalJob.apps ?? renewModalJob.totalApplications ?? 0} applications while calculating a fresh UTC expiry date.
            </p>
            <Field label="Select New Expiry Duration">
              <select value={renewDays} onChange={(e) => setRenewDays(Number(e.target.value))}>
                <option value={15}>15 Days</option>
                <option value={30}>30 Days (Default)</option>
                <option value={45}>45 Days</option>
                <option value={60}>60 Days</option>
              </select>
            </Field>
            <div className="rc-badge info" style={{ alignSelf: 'flex-start' }}>
              New Expiry Date (UTC): {new Date(Date.now() + Number(renewDays) * 86400000).toISOString().slice(0, 10)}
            </div>
            <Field label="Renewal Notes (optional)" wide>
              <input
                value={renewNotes}
                onChange={(e) => setRenewNotes(e.target.value)}
                placeholder="e.g. Extending hiring window for Q1 cohort"
              />
            </Field>
            <div className="row end" style={{ gap: 8 }}>
              <Btn type="button" onClick={() => setRenewModalJob(null)}>Cancel</Btn>
              <Btn v="primary" type="submit" disabled={renewing}>
                {renewing ? 'Renewing...' : `Renew for ${renewDays} Days`}
              </Btn>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
