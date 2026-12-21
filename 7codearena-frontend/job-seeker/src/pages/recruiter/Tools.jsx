import { useState, useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Card, Table, Badge, Btn, Field, PageHead, Avatar, Modal, Empty } from '../../components/UI.jsx'
import { api, getAuthToken } from '../../utils/api.js'

const MESSAGE_TEMPLATES = [
  {
    id: 'shortlist',
    label: 'Shortlist Invitation',
    body: 'Hi {{name}}, congrats! You have been shortlisted for {{role}} at 7CodeArena. Please confirm your availability for a 45-minute technical interview this week.'
  },
  {
    id: 'assessment',
    label: 'Coding Assessment Invite',
    body: 'Hi {{name}}, thanks for applying for {{role}}. We have assigned your Coding & Technical Assessment in the portal—kindly complete it before the deadline.'
  },
  {
    id: 'interview',
    label: 'Interview Reminder',
    body: 'Hi {{name}}, reminder that your interview for {{role}} is scheduled via video link. Please join 5 minutes early with a working mic and IDE.'
  },
  {
    id: 'offer',
    label: 'Selection & Offer Next Step',
    body: 'Hi {{name}}, great performance across all rounds for {{role}}! Our HR team will dispatch your formal offer details shortly.'
  }
]

function escapeReportHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildScorecardHtml(sub) {
  const pct = sub.maxScore ? Math.round((Number(sub.score || 0) / Number(sub.maxScore)) * 100) : Number(sub.score || 0)
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>Assessment Report - ${escapeReportHtml(sub.candidateName || sub.id)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:36px auto;padding:0 20px;color:#101828}
.hdr{border-bottom:2px solid #3A0F34;padding-bottom:12px;margin-bottom:20px}
.box{border:1px solid #DDE3E8;border-radius:10px;padding:16px;margin-bottom:16px}
.row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #F2F4F7}</style></head>
<body><div class="hdr"><h1>7CodeArena Candidate Assessment Report</h1><p>Generated ${new Date().toLocaleDateString('en-IN')}</p></div>
<div class="box">
<div class="row"><strong>Candidate</strong><span>${escapeReportHtml(sub.candidateName || 'Candidate')}</span></div>
<div class="row"><strong>Assessment</strong><span>${escapeReportHtml(sub.testTitle || sub.testId || 'Technical Test')}</span></div>
<div class="row"><strong>Score</strong><span>${escapeReportHtml(sub.score)} / ${escapeReportHtml(sub.maxScore || 100)} (${pct}%)</span></div>
<div class="row"><strong>Proctoring Flags</strong><span>${escapeReportHtml(sub.flags || 'Clean')}</span></div>
<div class="row"><strong>Status</strong><span>${escapeReportHtml(sub.status || 'Evaluated')}</span></div>
<div class="row"><strong>Submitted</strong><span>${escapeReportHtml(sub.date || 'Recent')}</span></div>
</div></body></html>`
}

export function Assessments() {
  const [searchParams] = useSearchParams()
  const [submissions, setSubmissions] = useState([])
  const [assessments, setAssessments] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [subPage, setSubPage] = useState(1)
  const [assPage, setAssPage] = useState(1)
  const PAGE_SIZE = 6
  const [showCreate, setShowCreate] = useState(searchParams.get('create') === 'true')
  const [reportSubmission, setReportSubmission] = useState(null)
  const [form, setForm] = useState({
    title: 'Full Stack Coding Round',
    type: 'Coding (IDE)',
    job: 'Frontend Engineer',
    mins: '60',
    totalMarks: '100',
    cutoff: '40',
    negativeMarking: '0.25',
    deadline: '30 Nov 2026, 11:59 PM IST'
  })
  const [toast, setToast] = useState('')
  const [toastTone, setToastTone] = useState('ok')

  const types = [
    ['Coding (IDE)', 'Live code with automated test cases'],
    ['Technical MCQ', 'Question bank with negative marking'],
    ['Aptitude', 'Logical reasoning and English']
  ]

  const loadData = async () => {
    try {
      const [subData, assData] = await Promise.allSettled([
        api.getSubmissions(),
        api.getAssessments()
      ])
      if (subData.status === 'fulfilled' && Array.isArray(subData.value)) setSubmissions(subData.value)
      if (assData.status === 'fulfilled' && Array.isArray(assData.value)) setAssessments(assData.value)
      if (subData.status === 'rejected' && assData.status === 'rejected') {
        setLoadError('Unable to load assessment records.')
      } else {
        setLoadError('')
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load assessment records.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      loadData()
    }, 15000)
    return () => clearInterval(interval)
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!form.title.trim()) {
      setToastTone('bad')
      setToast('Assessment title is required.')
      return
    }
    try {
      const created = await api.createAssessment(form)
      setAssessments(prev => [created, ...prev])
      setShowCreate(false)
      setToastTone('ok')
      setToast(`Assessment "${created.title}" created and ready for candidates.`)
      setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setToastTone('bad')
      setToast(`Error creating assessment: ${err.message}`)
    }
  }

  const openWithType = (typeName) => {
    setForm(prev => ({ ...prev, type: typeName, title: `${typeName} Assessment` }))
    setShowCreate(true)
  }

  const downloadScorecardFile = (sub) => {
    const html = buildScorecardHtml(sub)
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `assessment-report-${String(sub.id || 'candidate').replace(/[^a-z0-9_-]/gi, '')}.html`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    setToast(`Downloaded scorecard for ${sub.candidateName || 'Candidate'}.`)
    setTimeout(() => setToast(''), 3500)
  }

  const printScorecardPdf = (sub) => {
    const win = window.open('', '_blank', 'width=820,height=640')
    if (win) {
      win.document.write(buildScorecardHtml(sub))
      win.document.close()
      win.focus()
      win.print()
    } else {
      window.print()
    }
  }

  const filteredSubmissions = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return submissions
    return submissions.filter((s) =>
      `${s.candidateName || ''} ${s.testTitle || ''} ${s.flags || ''}`.toLowerCase().includes(q)
    )
  }, [submissions, search])

  const filteredAssessments = useMemo(() => {
    const q = search.trim().toLowerCase()
    return assessments.filter((a) => {
      const matchesType = typeFilter === 'All' || String(a.type || '') === typeFilter
      const matchesQ = !q || `${a.title || ''} ${a.job || ''} ${a.type || ''}`.toLowerCase().includes(q)
      return matchesType && matchesQ
    })
  }, [assessments, search, typeFilter])

  useEffect(() => { setSubPage(1); setAssPage(1) }, [search, typeFilter])

  const totalSubPages = Math.max(1, Math.ceil(filteredSubmissions.length / PAGE_SIZE))
  const safeSubPage = Math.min(subPage, totalSubPages)
  const pagedSubmissions = filteredSubmissions.slice((safeSubPage - 1) * PAGE_SIZE, safeSubPage * PAGE_SIZE)

  const totalAssPages = Math.max(1, Math.ceil(filteredAssessments.length / PAGE_SIZE))
  const safeAssPage = Math.min(assPage, totalAssPages)
  const pagedAssessments = filteredAssessments.slice((safeAssPage - 1) * PAGE_SIZE, safeAssPage * PAGE_SIZE)

  const submissionRows = pagedSubmissions.map((submission) => [
    <b key={'n-' + submission.id}>{submission.candidateName}</b>,
    submission.testTitle,
    `${submission.score}/${submission.maxScore || 100}`,
    submission.flags === 'Clean' ? (
      <Badge tone="ok">Clean</Badge>
    ) : (
      <Badge tone="bad">{submission.flags}</Badge>
    ),
    <Btn key={'b-' + submission.id} v="sm" onClick={() => setReportSubmission(submission)}>
      PDF
    </Btn>
  ])

  return (
    <>
      <PageHead title="Assessments" sub="Create tests, track submissions, download reports">
        <div className="row wrap" style={{ gap: 8 }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search test or candidate..."
            aria-label="Search assessments"
          />
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter assessment type">
            <option value="All">All Types</option>
            <option value="Coding (IDE)">Coding (IDE)</option>
            <option value="Technical MCQ">Technical MCQ</option>
            <option value="Aptitude">Aptitude</option>
          </select>
          <Btn v="primary" onClick={() => setShowCreate(true)}>
            Create assessment
          </Btn>
        </div>
      </PageHead>
      {loadError && (
        <p className="rc-badge warn" role="alert" style={{ padding: '8px 12px', borderRadius: 8 }}>
          {loadError}
        </p>
      )}
      {toast && (
        <p className={toastTone === 'bad' ? 'rc-badge bad' : 'toast'} role={toastTone === 'bad' ? 'alert' : 'status'}>
          {toast}
        </p>
      )}
      <div className="grid3">
        {types.map(([typeName, description]) => (
          <Card key={typeName}>
            <h2>{typeName}</h2>
            <p className="muted">{description}</p>
            <Btn v="sm" onClick={() => openWithType(typeName)}>
              Create
            </Btn>
          </Card>
        ))}
      </div>
      <div className="split">
        <Card title="Submissions" action={<span className="muted">{filteredSubmissions.length}</span>}>
          {loading ? (
            <p className="muted">Loading submissions...</p>
          ) : submissionRows.length ? (
            <>
              <Table cols={['Candidate', 'Test', 'Score', 'Flags', 'Report']} rows={submissionRows} />
              {totalSubPages > 1 && (
                <div className="row between" style={{ marginTop: 10 }}>
                  <span className="muted" style={{ fontSize: 12 }}>Page {safeSubPage} of {totalSubPages}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Btn v="sm" disabled={safeSubPage <= 1} onClick={() => setSubPage(p => Math.max(1, p - 1))}>Prev</Btn>
                    <Btn v="sm" disabled={safeSubPage >= totalSubPages} onClick={() => setSubPage(p => Math.min(totalSubPages, p + 1))}>Next</Btn>
                  </div>
                </div>
              )}
            </>
          ) : (
            <Empty>No assessment submissions recorded yet.</Empty>
          )}
        </Card>
        <Card title="Active Assessments" action={<span className="muted">{filteredAssessments.length}</span>}>
          {loading ? (
            <p className="muted">Loading assessments...</p>
          ) : pagedAssessments.length === 0 ? (
            <Empty>No assessments scheduled yet.</Empty>
          ) : (
            <>
              {pagedAssessments.map((assessment) => (
                <div className="li" key={assessment.id}>
                  <div className="grow">
                    <b>{assessment.title}</b>
                    <div className="muted">
                      {assessment.job} · {assessment.mins} mins · Due {assessment.deadline}
                    </div>
                  </div>
                  <Badge tone="info">{assessment.status}</Badge>
                </div>
              ))}
              {totalAssPages > 1 && (
                <div className="row between" style={{ marginTop: 10 }}>
                  <span className="muted" style={{ fontSize: 12 }}>Page {safeAssPage} of {totalAssPages}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Btn v="sm" disabled={safeAssPage <= 1} onClick={() => setAssPage(p => Math.max(1, p - 1))}>Prev</Btn>
                    <Btn v="sm" disabled={safeAssPage >= totalAssPages} onClick={() => setAssPage(p => Math.min(totalAssPages, p + 1))}>Next</Btn>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
      </div>

      {showCreate && (
        <Modal title="Create New Assessment" onClose={() => setShowCreate(false)}>
          <form onSubmit={handleCreate} className="form">
            <Field label="Assessment Title">
              <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
            </Field>
            <Field label="Assessment Type">
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="Coding (IDE)">Coding (IDE)</option>
                <option value="Technical MCQ">Technical MCQ</option>
                <option value="Aptitude">Aptitude</option>
              </select>
            </Field>
            <Field label="Linked Job Role">
              <input value={form.job} onChange={(e) => setForm({ ...form, job: e.target.value })} required />
            </Field>
            <Field label="Duration (minutes)">
              <input type="number" value={form.mins} onChange={(e) => setForm({ ...form, mins: e.target.value })} />
            </Field>
            <Field label="Total Marks">
              <input type="number" value={form.totalMarks} onChange={(e) => setForm({ ...form, totalMarks: e.target.value })} />
            </Field>
            <Field label="Passing Cutoff">
              <input type="number" value={form.cutoff} onChange={(e) => setForm({ ...form, cutoff: e.target.value })} />
            </Field>
            <Field label="Deadline" wide>
              <input value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            </Field>
            <div className="wide row end">
              <Btn type="button" onClick={() => setShowCreate(false)}>Cancel</Btn>
              <Btn type="submit" v="primary">Publish Assessment</Btn>
            </div>
          </form>
        </Modal>
      )}
      {reportSubmission && (
        <Modal title="Candidate Assessment Scorecard (PDF)" onClose={() => setReportSubmission(null)}>
          <div className="stack" style={{ gap: 10 }}>
            <div><strong>Candidate:</strong> {reportSubmission.candidateName || 'Candidate'}</div>
            <div><strong>Assessment:</strong> {reportSubmission.testTitle || reportSubmission.testId || 'Technical Test'}</div>
            <div><strong>Score:</strong> {reportSubmission.score} / {reportSubmission.maxScore || 100}</div>
            <div><strong>Integrity Flags:</strong> <Badge tone={reportSubmission.flags === 'Clean' ? 'ok' : 'bad'}>{reportSubmission.flags || 'Clean'}</Badge></div>
            <div><strong>Submitted:</strong> {reportSubmission.date || 'Recent'}</div>
            <div className="row end" style={{ gap: 8, marginTop: 8 }}>
              <Btn type="button" onClick={() => downloadScorecardFile(reportSubmission)}>Download Report</Btn>
              <Btn type="button" v="primary" onClick={() => printScorecardPdf(reportSubmission)}>Print / Save PDF</Btn>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}

export function Messages() {
  const [searchParams] = useSearchParams()
  const [recipients, setRecipients] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [inboxSearch, setInboxSearch] = useState('')
  const [inboxPage, setInboxPage] = useState(1)
  const INBOX_PAGE_SIZE = 10
  const [selectedKey, setSelectedKey] = useState('')
  const [messages, setMessages] = useState([])
  const [msgError, setMsgError] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [templateNotice, setTemplateNotice] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    const tasks = [api.getCandidates()]
    if (getAuthToken() && api.getAdminApplications) {
      tasks.push(api.getAdminApplications({ limit: 100 }))
    }
    Promise.allSettled(tasks)
      .then(([candRes, appRes]) => {
        if (!active) return
        const merged = []
        const seenEmails = new Set()
        const candList = candRes?.status === 'fulfilled' && Array.isArray(candRes.value) ? candRes.value : []
        const appList = appRes?.status === 'fulfilled' && Array.isArray(appRes.value?.applications)
          ? appRes.value.applications
          : []

        appList.forEach((a) => {
          const email = (a.email || a.candidateEmail || '').toLowerCase()
          const matchedCand = candList.find((c) =>
            String(c.id) === String(a.candidateId) || (email && c.email?.toLowerCase() === email)
          )
          if (email) seenEmails.add(email)
          merged.push({
            key: `app:${a.id || a._id}`,
            applicationId: a.id || a._id,
            candidateId: matchedCand?.id || a.candidateId || null,
            name: a.fullName || a.candidateName || matchedCand?.name || 'Applicant',
            role: a.role || matchedCand?.role || 'Applicant',
            email: a.email || a.candidateEmail || ''
          })
        })

        candList.forEach((c) => {
          const email = (c.email || '').toLowerCase()
          if (email && seenEmails.has(email)) return
          merged.push({
            key: `cand:${c.id}`,
            applicationId: null,
            candidateId: c.id,
            name: c.name || 'Candidate',
            role: c.role || 'Candidate',
            email: c.email || ''
          })
        })

        setRecipients(merged)
        const qApp = searchParams.get('applicationId')
        const qCand = searchParams.get('candidateId')
        const preselect = merged.find((r) =>
          (qApp && String(r.applicationId) === String(qApp)) ||
          (qCand && String(r.candidateId) === String(qCand))
        ) || merged[0]
        if (preselect) setSelectedKey(preselect.key)
        setLoadError(candRes?.status === 'rejected' ? 'Unable to load workspace candidates.' : '')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const filteredRecipients = useMemo(() => {
    const q = inboxSearch.trim().toLowerCase()
    if (!q) return recipients
    return recipients.filter((r) =>
      `${r.name} ${r.role} ${r.email}`.toLowerCase().includes(q)
    )
  }, [recipients, inboxSearch])

  const totalInboxPages = Math.max(1, Math.ceil(filteredRecipients.length / INBOX_PAGE_SIZE))
  const safeInboxPage = Math.min(inboxPage, totalInboxPages)
  const pagedRecipients = filteredRecipients.slice((safeInboxPage - 1) * INBOX_PAGE_SIZE, safeInboxPage * INBOX_PAGE_SIZE)

  useEffect(() => { setInboxPage(1) }, [inboxSearch])

  const selectedCandidate = filteredRecipients.find((r) => r.key === selectedKey) || pagedRecipients[0] || null

  const loadMessages = async () => {
    if (!selectedCandidate) {
      setMessages([])
      return
    }
    try {
      const data = await api.getMessages(selectedCandidate.candidateId, selectedCandidate.applicationId)
      if (Array.isArray(data)) setMessages(data)
    } catch (err) {
      console.warn('Messages load error:', err)
    }
  }

  useEffect(() => {
    loadMessages()
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      loadMessages()
    }, 12000)
    return () => clearInterval(interval)
  }, [selectedCandidate?.key])

  const handleSend = async () => {
    if (!text.trim() || sending || !selectedCandidate) return
    setMsgError('')
    setSending(true)
    const toSend = text.trim()
    try {
      const newMsg = await api.sendMessage(
        toSend,
        selectedCandidate.candidateId,
        'recruiter',
        'Talent Team',
        selectedCandidate.applicationId
      )
      setMessages((prev) => [...prev, newMsg])
      setText('')
    } catch (err) {
      setMsgError(err.message || 'Could not send message. Please try again.')
    } finally {
      setSending(false)
    }
  }

  const applyTemplate = (tpl) => {
    const candidateName = selectedCandidate?.name || 'Candidate'
    const roleName = selectedCandidate?.role || 'this role'
    const filled = tpl.body.replace(/\{\{name\}\}/g, candidateName).replace(/\{\{role\}\}/g, roleName)
    setText(filled)
    setShowTemplates(false)
    setTemplateNotice(`Inserted "${tpl.label}" template for ${candidateName}.`)
    setTimeout(() => setTemplateNotice(''), 3000)
  }

  return (
    <>
      <PageHead title="Messages" sub="Talk to candidates and manage templates">
        <Btn onClick={() => setShowTemplates(true)}>Templates</Btn>
      </PageHead>
      {loadError && <p className="rc-badge warn" role="alert" style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 8 }}>{loadError}</p>}
      {msgError && <p className="rc-badge bad" role="alert" style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 8 }}>{msgError}</p>}
      {templateNotice && <p className="toast" role="status" style={{ marginBottom: 10 }}>{templateNotice}</p>}
      <div className="split">
        <Card title="Inbox" action={<span className="muted">{filteredRecipients.length}</span>}>
          <input
            type="search"
            value={inboxSearch}
            onChange={(e) => setInboxSearch(e.target.value)}
            placeholder="Search candidate or role..."
            aria-label="Search conversations"
            style={{ width: '100%', marginBottom: 10 }}
          />
          {loading ? (
            <p className="muted">Loading candidate conversations...</p>
          ) : pagedRecipients.length === 0 ? (
            <Empty>No candidates in workspace match this filter.</Empty>
          ) : (
            <>
              {pagedRecipients.map((candidate) => (
                <button
                  key={candidate.key}
                  type="button"
                  className={'li pick' + (selectedCandidate?.key === candidate.key ? ' on' : '')}
                  onClick={() => setSelectedKey(candidate.key)}
                >
                  <Avatar name={candidate.name} />
                  <span className="grow">
                    <b>{candidate.name}</b>
                    <span className="muted block">Re: {candidate.role}</span>
                  </span>
                </button>
              ))}
              {totalInboxPages > 1 && (
                <div className="row between" style={{ marginTop: 10 }}>
                  <span className="muted" style={{ fontSize: 12 }}>Page {safeInboxPage} of {totalInboxPages}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Btn v="sm" disabled={safeInboxPage <= 1} onClick={() => setInboxPage(p => Math.max(1, p - 1))}>Prev</Btn>
                    <Btn v="sm" disabled={safeInboxPage >= totalInboxPages} onClick={() => setInboxPage(p => Math.min(totalInboxPages, p + 1))}>Next</Btn>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
        <Card title={selectedCandidate?.name || 'Candidate'}>
          <div className="thread">
            {messages.length === 0 ? (
              <p className="muted">No messages yet with {selectedCandidate?.name}.</p>
            ) : (
              messages.map((message) => (
                <p key={message.id} className={'bubble' + (message.sender === 'recruiter' ? ' me' : '')}>
                  {message.text}
                </p>
              ))
            )}
          </div>
          <Field label="Reply" wide>
            <textarea
              rows="3"
              value={text}
              placeholder="Write a message to the candidate..."
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSend()
                }
              }}
            />
          </Field>
          <div className="row end">
            <Btn onClick={() => setText('Your assessment invitation has been sent. Please complete it before the deadline.')}>
              Use invite template
            </Btn>
            <Btn v="primary" disabled={sending || !text.trim()} onClick={handleSend}>
              {sending ? 'Sending...' : 'Send'}
            </Btn>
          </div>
        </Card>
      </div>

      {showTemplates && (
        <Modal title="Recruiter Message Templates" onClose={() => setShowTemplates(false)}>
          <div className="stack" style={{ gap: 10 }}>
            <p className="muted" style={{ fontSize: 12.5 }}>
              Select a template to insert into your message for <strong>{selectedCandidate?.name || 'the selected candidate'}</strong>.
            </p>
            {MESSAGE_TEMPLATES.map((tpl) => (
              <div className="li" key={tpl.id} style={{ alignItems: 'flex-start' }}>
                <div className="grow">
                  <b>{tpl.label}</b>
                  <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{tpl.body}</p>
                </div>
                <Btn v="sm" onClick={() => applyTemplate(tpl)}>Use Template</Btn>
              </div>
            ))}
            <div className="row end">
              <Btn onClick={() => setShowTemplates(false)}>Close</Btn>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
