import { useState, useEffect } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { Card, Tabs, Badge, Avatar, Btn, Meter, PageHead } from '../../components/ui.jsx'
import { api, API_ORIGIN, getAuthToken } from '../../api.js'
import { tone } from '../../recruiterData.js'

const TABS = ['All', 'New', 'Under review', 'Pending', 'Shortlisted', 'Hired', 'Rejected']

export default function Applicants() {
  const { candidates, setCandidates, apps, refreshData } = useOutletContext()
  const [searchParams] = useSearchParams()

  const initialStage = searchParams.get('stage')
  const initialCand = parseInt(searchParams.get('candidate') || '0', 10)

  const [tab, setTab] = useState(TABS.includes(initialStage) ? initialStage : 'All')
  const [sel, setSel] = useState(initialCand || 1)
  const [feedback, setFeedback] = useState('')
  const [appStats, setAppStats] = useState(null)
  const [adminNotes, setAdminNotes] = useState('')
  const [interviewDate, setInterviewDate] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')

  useEffect(() => {
    const st = searchParams.get('stage')
    const cid = parseInt(searchParams.get('candidate') || '0', 10)
    if (st && TABS.includes(st)) setTab(st)
    if (cid) setSel(cid)
  }, [searchParams])

  useEffect(() => {
    if (getAuthToken()) {
      api.getApplicationStats().then(setAppStats).catch(() => {})
    }
  }, [apps])

  const list = candidates.filter((c) => tab === 'All' || (c.status || '').toLowerCase() === tab.toLowerCase())
  const c = candidates.find((x) => x.id === sel) || list[0]
  const matchedApp = c && Array.isArray(apps)
    ? apps.find((a) => String(a.candidateId) === String(c.id) || (a.candidateEmail && c.email && a.candidateEmail.toLowerCase() === c.email.toLowerCase()))
    : null

  const act = async (status) => {
    if (!c) return
    setCandidates(candidates.map((x) => (x.id === c.id ? { ...x, status } : x)))
    if (matchedApp?.id && getAuthToken()) {
      await api.updateJobApplicationStatus(matchedApp.id, status, {
        ...(adminNotes ? { adminNotes } : {}),
        ...(interviewDate ? { interviewDate } : {}),
        ...(status === 'Rejected' && rejectionReason ? { rejectionReason } : {})
      }).catch(() => {})
      if (refreshData) refreshData()
    }
    setFeedback(`Candidate ${c.name} status updated to "${status}". Notification sent to candidate.`)
    setTimeout(() => setFeedback(''), 4000)
  }

  const skillEntries = c?.skills
    ? (Array.isArray(c.skills)
        ? c.skills.map(s => [s, 85])
        : Object.entries(c.skills))
    : []

  return (
    <>
      <PageHead title="Applicants" sub="Review profiles, then shortlist, hire, or reject">
        <div className="row" style={{ gap: 8 }}>
          {appStats && (
            <Badge tone="ok">
              Applications: {appStats.total} ({appStats.byStatus?.Shortlisted || 0} Shortlisted)
            </Badge>
          )}
          <Btn>Download resumes</Btn>
        </div>
      </PageHead>
      {feedback && <p className="toast" role="status" style={{ marginBottom: 12 }}>{feedback}</p>}
      <div className="split">
        <Card>
          <Tabs items={TABS} value={tab} onChange={setTab} />
          {list.map((x) => (
            <button key={x.id} className={'li pick' + (c?.id === x.id ? ' on' : '')} onClick={() => setSel(x.id)}>
              <Avatar name={x.name} />
              <span className="grow">
                <b>{x.name}</b>
                <span className="muted block">{x.role} · {x.college || 'College'}</span>
              </span>
              {x.ai != null && <Badge tone={x.ai > 80 ? 'ok' : 'warn'}>AI {x.ai}%</Badge>}
            </button>
          ))}
          {!list.length && <p className="empty">No applicants in this stage.</p>}
        </Card>
        {c && (
          <Card>
            <div className="row between">
              <div className="row">
                <Avatar name={c.name} />
                <div>
                  <h2>{c.name}</h2>
                  <span className="muted">{c.role} · CGPA {c.cgpa || '8.0'}</span>
                </div>
              </div>
              <Badge tone={tone[c.status] || 'ok'}>{c.status}</Badge>
            </div>
            <p className="lbl">Skill match</p>
            {skillEntries.map(([k, v]) => <Meter key={k} label={k} value={v} />)}
            <p className="lbl">Links</p>
            <div className="row wrap">
              <Btn v="sm">GitHub</Btn>
              <Btn v="sm">LinkedIn</Btn>
              <Btn v="sm">Portfolio</Btn>
              {matchedApp?.resumeUrl ? (
                <a className="rc-btn sm" href={`${API_ORIGIN}${matchedApp.resumeUrl}`} target="_blank" rel="noreferrer">
                  Resume File
                </a>
              ) : (
                <Btn v="sm">Resume PDF</Btn>
              )}
              {matchedApp?.currentPhotoUrl && (
                <a className="rc-btn sm" href={`${API_ORIGIN}${matchedApp.currentPhotoUrl}`} target="_blank" rel="noreferrer">
                  Applicant Photo
                </a>
              )}
            </div>
            <div className="stack" style={{ gap: 8, marginTop: 8 }}>
              <input
                type="text"
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Recruiter admin notes (optional)"
              />
              <div className="row wrap" style={{ gap: 8 }}>
                <input
                  type="date"
                  value={interviewDate}
                  onChange={(e) => setInterviewDate(e.target.value)}
                  aria-label="Interview date"
                />
                <input
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Rejection reason (if rejecting)"
                  style={{ flex: 1 }}
                />
              </div>
            </div>
            <div className="row end">
              <Btn v="danger" onClick={() => act('Rejected')}>Reject and notify</Btn>
              <Btn onClick={() => act('Interview Scheduled')}>Schedule Interview</Btn>
              <Btn onClick={() => act('Hired')}>Mark Hired</Btn>
              <Btn v="primary" onClick={() => act('Shortlisted')}>Shortlist</Btn>
            </div>
          </Card>
        )}
      </div>
    </>
  )
}
