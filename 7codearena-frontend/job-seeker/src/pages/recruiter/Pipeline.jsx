import { useState, useEffect, useMemo } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { Card, Tabs, Table, Badge, Btn, Field, PageHead, Modal, Empty } from '../../components/UI.jsx'
import { api, getAuthToken } from '../../utils/api.js'

const STAGES = ['Shortlisted', 'Interview Scheduled', 'Selected', 'Hired']
const EVALUATION_CRITERIA = ['Problem solving', 'Code quality', 'Communication', 'System design']

export function Shortlisted() {
  const { candidates = [], setCandidates } = useOutletContext() || {}
  const [stageTab, setStageTab] = useState('All')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 8
  const [selectedIds, setSelectedIds] = useState([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const pipelineList = useMemo(() => candidates.filter((c) =>
    STAGES.includes(c.status) || Number(c.ai || 0) >= 70
  ), [candidates])

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const moveStage = async (candidate, direction) => {
    setErrorMsg('')
    setFeedback('')
    const currentIdx = STAGES.indexOf(candidate.status)
    const nextIdx = direction === 'up'
      ? Math.min(STAGES.length - 1, currentIdx < 0 ? 1 : currentIdx + 1)
      : Math.max(0, currentIdx <= 0 ? 0 : currentIdx - 1)
    const nextStatus = STAGES[nextIdx]
    const prevCandidates = candidates
    if (setCandidates) {
      setCandidates((prev) => prev.map((c) => (c.id === candidate.id ? { ...c, status: nextStatus } : c)))
    }
    try {
      await api.updateCandidateStatus(candidate.id, nextStatus)
      setFeedback(`Moved ${candidate.name} to ${nextStatus}.`)
      setTimeout(() => setFeedback(''), 3000)
    } catch (err) {
      if (setCandidates) setCandidates(prevCandidates)
      setErrorMsg(err.message || `Could not move ${candidate.name} to ${nextStatus}.`)
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return pipelineList.filter((c) => {
      const matchesStage = stageTab === 'All' || c.status === stageTab
      const matchesQ = !q || `${c.name} ${c.role} ${c.college || ''}`.toLowerCase().includes(q)
      return matchesStage && matchesQ
    })
  }, [pipelineList, stageTab, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  useEffect(() => { setPage(1) }, [stageTab, search])

  const candidateRows = paged.map((candidate) => [
    <input
      key={'cb-' + candidate.id}
      type="checkbox"
      checked={selectedIds.includes(candidate.id)}
      onChange={() => toggleSelect(candidate.id)}
      aria-label={'Compare ' + candidate.name}
    />,
    <b key={'n-' + candidate.id}>{candidate.name}</b>,
    candidate.role,
    candidate.ai ? `${candidate.ai}%` : '—',
    <Badge key={'b-' + candidate.id} tone="info">
      {candidate.status || 'Shortlisted'}
    </Badge>,
    <div key={'a-' + candidate.id} className="row" style={{ gap: 6 }}>
      <Btn v="sm" onClick={() => moveStage(candidate, 'up')}>Advance</Btn>
      <Btn v="sm" onClick={() => moveStage(candidate, 'down')}>Demote</Btn>
    </div>
  ])

  const comparedCandidates = pipelineList.filter((c) => selectedIds.includes(c.id))

  return (
    <>
      <PageHead title="Shortlisted & Hiring Pipeline" sub="Candidates moving through your evaluation rounds">
        <div className="row wrap" style={{ gap: 8 }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search candidate, role..."
            aria-label="Search pipeline candidates"
          />
          <Btn disabled={selectedIds.length < 2} onClick={() => setCompareOpen(true)}>
            Compare selected ({selectedIds.length})
          </Btn>
        </div>
      </PageHead>
      {errorMsg && <p className="rc-badge bad" role="alert" style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8 }}>{errorMsg}</p>}
      {feedback && <p className="toast" role="status" style={{ marginBottom: 12 }}>{feedback}</p>}
      <Card>
        <Tabs items={['All', ...STAGES]} value={stageTab} onChange={setStageTab} />
        {candidateRows.length ? (
          <>
            <Table cols={['', 'Candidate', 'Role', 'AI match', 'Stage', 'Actions']} rows={candidateRows} />
            {totalPages > 1 && (
              <div className="row between" style={{ marginTop: 12 }}>
                <span className="muted" style={{ fontSize: 12 }}>Page {safePage} of {totalPages} ({filtered.length} total)</span>
                <div className="row" style={{ gap: 6 }}>
                  <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                  <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                </div>
              </div>
            )}
          </>
        ) : (
          <Empty>No shortlisted candidates in this stage yet.</Empty>
        )}
      </Card>

      {compareOpen && (
        <Modal title="Side-by-Side Candidate Comparison" onClose={() => setCompareOpen(false)}>
          <Table
            cols={['Candidate', 'Role', 'CGPA / Exp', 'AI Match', 'Stage']}
            rows={comparedCandidates.map((c) => [
              <strong key={c.id}>{c.name}</strong>,
              c.role,
              c.cgpa ? `CGPA ${c.cgpa}` : (c.exp || '—'),
              c.ai ? `${c.ai}%` : '—',
              c.status || 'Shortlisted'
            ])}
          />
        </Modal>
      )}
    </>
  )
}

export function Interviews() {
  const { candidates = [] } = useOutletContext() || {}
  const [searchParams] = useSearchParams()
  const [interviews, setInterviews] = useState([])
  const [applicantOptions, setApplicantOptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 8
  const [selectedId, setSelectedId] = useState(null)
  const [score, setScore] = useState({})
  const [feedbackNotes, setFeedbackNotes] = useState('')
  const [result, setResult] = useState('')
  const [resultTone, setResultTone] = useState('ok')
  const [showSchedule, setShowSchedule] = useState(searchParams.get('schedule') === 'true')
  const [schedForm, setSchedForm] = useState({
    targetKey: '',
    candidateId: null,
    applicationId: null,
    name: '',
    role: 'Software Engineer',
    time: '04:00 PM IST',
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    round: 'Technical Round 1',
    mode: 'Online'
  })

  const loadInterviews = async () => {
    setLoading(true)
    setLoadError('')
    try {
      const data = await api.getInterviews()
      if (Array.isArray(data)) {
        setInterviews(data)
        if (!selectedId && data.length) setSelectedId(data[0].id)
      }
      if (getAuthToken() && api.getAdminApplications) {
        api.getAdminApplications({ limit: 100 }).then((res) => {
          if (res && Array.isArray(res.applications)) setApplicantOptions(res.applications)
        }).catch(() => {})
      }
    } catch (err) {
      setLoadError(err.message || 'Unable to load interviews.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInterviews()
  }, [])

  const targetChoices = useMemo(() => {
    const list = []
    applicantOptions.forEach((a) => {
      list.push({
        key: `app:${a.id || a._id}`,
        applicationId: a.id || a._id,
        candidateId: a.candidateId || null,
        name: a.fullName || a.candidateName || 'Applicant',
        role: a.role || 'Candidate'
      })
    })
    candidates.forEach((c) => {
      list.push({
        key: `cand:${c.id}`,
        applicationId: null,
        candidateId: c.id,
        name: c.name || 'Candidate',
        role: c.role || 'Software Engineer'
      })
    })
    return list
  }, [applicantOptions, candidates])

  const filteredInterviews = useMemo(() => {
    const q = search.trim().toLowerCase()
    return interviews.filter((i) => {
      const matchesStatus = statusFilter === 'All' || (i.status || 'Scheduled') === statusFilter
      const matchesQ = !q || `${i.name} ${i.role} ${i.round}`.toLowerCase().includes(q)
      return matchesStatus && matchesQ
    })
  }, [interviews, search, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredInterviews.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedInterviews = filteredInterviews.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  useEffect(() => { setPage(1) }, [search, statusFilter])

  const activeInterview = filteredInterviews.find((i) => i.id === selectedId) || pagedInterviews[0] || null
  const isTerminal = activeInterview && ['Completed', 'Cancelled'].includes(activeInterview.status)

  useEffect(() => {
    if (activeInterview) {
      setScore(activeInterview.score && typeof activeInterview.score === 'object' ? activeInterview.score : {})
      setFeedbackNotes(activeInterview.notes || '')
    }
  }, [activeInterview?.id])

  const handleSchedule = async (e) => {
    e.preventDefault()
    setResult('')
    if (!schedForm.name.trim()) {
      setResultTone('bad')
      setResult('Candidate name is required to schedule an interview.')
      return
    }
    try {
      const payload = {
        name: schedForm.name.trim(),
        role: schedForm.role.trim() || 'Candidate',
        jobTitle: schedForm.role.trim() || 'Candidate',
        time: schedForm.time,
        date: schedForm.date,
        round: schedForm.round,
        mode: schedForm.mode,
        ...(schedForm.candidateId ? { candidateId: schedForm.candidateId } : {}),
        ...(schedForm.applicationId ? { applicationId: schedForm.applicationId } : {})
      }
      const newInterview = await api.scheduleInterview(payload)
      setInterviews((prev) => [newInterview, ...prev])
      setSelectedId(newInterview.id)
      setShowSchedule(false)
      setResultTone('ok')
      setResult('Interview scheduled and invitation sent to ' + payload.name)
    } catch (err) {
      setResultTone('bad')
      setResult(err.message || 'Could not schedule interview.')
    }
  }

  const submitEval = async (decision) => {
    if (!activeInterview?.id || isTerminal) return
    const nextStatus = decision === 'Pass' ? 'Completed' : 'Cancelled'
    try {
      await api.updateInterview(activeInterview.id, {
        status: nextStatus,
        score,
        notes: feedbackNotes,
        decision
      })
      setInterviews((prev) => prev.map((i) => (
        i.id === activeInterview.id ? { ...i, status: nextStatus, score, notes: feedbackNotes, decision } : i
      )))
      setResultTone('ok')
      setResult(`Evaluation saved for ${activeInterview.name}: ${decision}`)
    } catch (err) {
      setResultTone('bad')
      setResult(err.message || 'Could not save evaluation.')
    }
  }

  return (
    <>
      <PageHead title="Interviews" sub="Schedule, run and score every live interview round">
        <div className="row wrap" style={{ gap: 8 }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search candidate, round..."
            aria-label="Search interviews"
          />
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter interview status">
            <option value="All">All Statuses</option>
            <option value="Scheduled">Scheduled</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>
          <Btn v="primary" onClick={() => setShowSchedule(true)}>Schedule interview</Btn>
        </div>
      </PageHead>
      {loadError && <p className="rc-badge warn" role="alert" style={{ marginBottom: 12, padding: '8px 12px', borderRadius: 8 }}>{loadError}</p>}
      <div className="split">
        <Card title="Scheduled Rounds" action={<span className="muted">{filteredInterviews.length} total</span>}>
          {loading ? (
            <p className="muted">Loading interviews...</p>
          ) : pagedInterviews.length === 0 ? (
            <Empty>No interviews scheduled matching this filter. Click &quot;Schedule interview&quot; to add one.</Empty>
          ) : (
            <>
              {pagedInterviews.map((interview) => (
                <div
                  className={'li' + (activeInterview?.id === interview.id ? ' on' : '')}
                  key={interview.id}
                  onClick={() => setSelectedId(interview.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <b className="time">{interview.time}</b>
                  <div className="grow">
                    <b>{interview.name}</b>
                    <div className="muted">
                      {interview.round} · {interview.role} · {interview.date}
                    </div>
                  </div>
                  <Badge tone={interview.status === 'Completed' ? 'ok' : interview.status === 'Cancelled' ? 'bad' : 'info'}>
                    {interview.status || 'Scheduled'}
                  </Badge>
                </div>
              ))}
              {totalPages > 1 && (
                <div className="row between" style={{ marginTop: 12 }}>
                  <span className="muted" style={{ fontSize: 12 }}>Page {safePage} of {totalPages}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                    <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                  </div>
                </div>
              )}
            </>
          )}
        </Card>
        <Card title={activeInterview ? `Evaluation · ${activeInterview.name}` : 'Interview Scorecard'}>
          {!activeInterview ? (
            <Empty>Select a scheduled interview to record scorecard feedback.</Empty>
          ) : (
            <>
              {EVALUATION_CRITERIA.map((criterion) => (
                <div className="rate" key={criterion}>
                  <span>{criterion}</span>
                  <div className="row">
                    {[1, 2, 3, 4, 5].map((rating) => (
                      <button
                        type="button"
                        key={rating}
                        disabled={isTerminal}
                        aria-pressed={score[criterion] === rating}
                        className={'dot' + (score[criterion] === rating ? ' on' : '')}
                        onClick={() => setScore({ ...score, [criterion]: rating })}
                      >
                        {rating}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              <Field label="Feedback notes" wide>
                <textarea
                  rows="3"
                  disabled={isTerminal}
                  value={feedbackNotes}
                  onChange={(e) => setFeedbackNotes(e.target.value)}
                  placeholder="Record technical observations and hiring recommendation..."
                />
              </Field>
              {isTerminal && (
                <p className="muted" style={{ fontSize: 12.5 }}>
                  This interview is marked {activeInterview.status}. Finalized scorecards are read-only.
                </p>
              )}
              {result && (
                <p className={resultTone === 'bad' ? 'rc-badge bad' : 'toast'} role={resultTone === 'bad' ? 'alert' : 'status'}>
                  {result}
                </p>
              )}
              <div className="row end" style={{ gap: 8 }}>
                <Btn v="danger" disabled={isTerminal} onClick={() => submitEval('Fail')}>Fail</Btn>
                <Btn v="primary" disabled={isTerminal} onClick={() => submitEval('Pass')}>Pass</Btn>
              </div>
            </>
          )}
        </Card>
      </div>

      {showSchedule && (
        <Modal title="Schedule an Interview" onClose={() => setShowSchedule(false)}>
          <form onSubmit={handleSchedule} className="form">
            {targetChoices.length > 0 && (
              <Field label="Link Applicant / Candidate (Optional)" wide>
                <select
                  value={schedForm.targetKey}
                  onChange={(e) => {
                    const picked = targetChoices.find((t) => t.key === e.target.value)
                    if (picked) {
                      setSchedForm((p) => ({
                        ...p,
                        targetKey: picked.key,
                        candidateId: picked.candidateId,
                        applicationId: picked.applicationId,
                        name: picked.name,
                        role: picked.role
                      }))
                    } else {
                      setSchedForm((p) => ({ ...p, targetKey: '', candidateId: null, applicationId: null }))
                    }
                  }}
                >
                  <option value="">-- Enter manually or select existing --</option>
                  {targetChoices.map((t) => (
                    <option key={t.key} value={t.key}>{t.name} ({t.role})</option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Candidate Name *">
              <input value={schedForm.name} onChange={(e) => setSchedForm({ ...schedForm, name: e.target.value })} placeholder="Candidate full name" required />
            </Field>
            <Field label="Role *">
              <input value={schedForm.role} onChange={(e) => setSchedForm({ ...schedForm, role: e.target.value })} required />
            </Field>
            <Field label="Date *">
              <input type="date" value={schedForm.date} onChange={(e) => setSchedForm({ ...schedForm, date: e.target.value })} required />
            </Field>
            <Field label="Time *">
              <input value={schedForm.time} onChange={(e) => setSchedForm({ ...schedForm, time: e.target.value })} required />
            </Field>
            <Field label="Round Type">
              <select value={schedForm.round} onChange={(e) => setSchedForm({ ...schedForm, round: e.target.value })}>
                <option>Technical Round 1</option>
                <option>Technical Round 2</option>
                <option>System Design</option>
                <option>HR Final Round</option>
              </select>
            </Field>
            <Field label="Mode">
              <select value={schedForm.mode} onChange={(e) => setSchedForm({ ...schedForm, mode: e.target.value })}>
                <option>Online</option>
                <option>Video</option>
                <option>In-person</option>
              </select>
            </Field>
            <div className="wide row end" style={{ marginTop: 10 }}>
              <Btn type="button" onClick={() => setShowSchedule(false)}>Cancel</Btn>
              <Btn type="submit" v="primary">Confirm &amp; Schedule</Btn>
            </div>
          </form>
        </Modal>
      )}
    </>
  )
}
