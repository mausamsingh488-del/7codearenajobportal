import { useState, useEffect } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { Card, Tabs, Table, Badge, Btn, Field, PageHead, Modal, Empty } from '../../components/UI.jsx'
import { api } from '../../utils/api.js'

const STAGES = ['Shortlisted', 'Interview Scheduled', 'Selected', 'Hired']
const EVALUATION_CRITERIA = ['Problem solving', 'Code quality', 'Communication', 'System design']

export function Shortlisted() {
  const { candidates = [], setCandidates } = useOutletContext() || {}
  const [stageTab, setStageTab] = useState('All')
  const [selectedIds, setSelectedIds] = useState([])
  const [compareOpen, setCompareOpen] = useState(false)

  const pipelineList = candidates.filter((c) =>
    STAGES.includes(c.status) || Number(c.ai || 0) >= 70
  )

  const toggleSelect = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const moveStage = (candidate, direction) => {
    const currentIdx = STAGES.indexOf(candidate.status)
    const nextIdx = direction === 'up'
      ? Math.min(STAGES.length - 1, currentIdx < 0 ? 1 : currentIdx + 1)
      : Math.max(0, currentIdx <= 0 ? 0 : currentIdx - 1)
    const nextStatus = STAGES[nextIdx]
    if (setCandidates) {
      setCandidates((prev) => prev.map((c) => (c.id === candidate.id ? { ...c, status: nextStatus } : c)))
    }
  }

  const filtered = pipelineList.filter((c) => stageTab === 'All' || c.status === stageTab)

  const candidateRows = filtered.map((candidate) => [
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
        <Btn disabled={selectedIds.length < 2} onClick={() => setCompareOpen(true)}>
          Compare selected ({selectedIds.length})
        </Btn>
      </PageHead>
      <Card>
        <Tabs items={['All', ...STAGES]} value={stageTab} onChange={setStageTab} />
        {candidateRows.length ? (
          <Table cols={['', 'Candidate', 'Role', 'AI match', 'Stage', 'Actions']} rows={candidateRows} />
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
  const [searchParams] = useSearchParams()
  const [interviews, setInterviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [score, setScore] = useState({})
  const [feedbackNotes, setFeedbackNotes] = useState('')
  const [result, setResult] = useState('')
  const [showSchedule, setShowSchedule] = useState(searchParams.get('schedule') === 'true')
  const [schedForm, setSchedForm] = useState({
    name: '',
    role: 'Software Engineer',
    time: '04:00 PM IST',
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    round: 'Technical Round 1',
    mode: 'Online'
  })

  const loadInterviews = async () => {
    try {
      const data = await api.getInterviews()
      if (Array.isArray(data)) {
        setInterviews(data)
        if (!selectedId && data.length) setSelectedId(data[0].id)
      }
    } catch (err) {
      console.warn('Interviews load error:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInterviews()
  }, [])

  const activeInterview = interviews.find((i) => i.id === selectedId) || interviews[0] || null

  const handleSchedule = async (e) => {
    e.preventDefault()
    if (!schedForm.name.trim()) return
    try {
      const newInterview = await api.scheduleInterview(schedForm)
      setInterviews((prev) => [newInterview, ...prev])
      setSelectedId(newInterview.id)
      setShowSchedule(false)
      setResult('Interview scheduled and invitation sent to ' + schedForm.name)
    } catch (err) {
      setResult(err.message || 'Could not schedule interview.')
    }
  }

  const submitEval = async (decision) => {
    if (!activeInterview?.id) return
    const nextStatus = decision === 'Pass' ? 'Completed' : 'Cancelled'
    try {
      await api.updateInterview(activeInterview.id, {
        status: nextStatus,
        score,
        notes: feedbackNotes,
        decision
      })
      setInterviews((prev) => prev.map((i) => (i.id === activeInterview.id ? { ...i, status: nextStatus } : i)))
      setResult(`Evaluation saved for ${activeInterview.name}: ${decision}`)
    } catch (err) {
      setResult(err.message || 'Could not save evaluation.')
    }
  }

  return (
    <>
      <PageHead title="Interviews" sub="Schedule, run and score every live interview round">
        <Btn v="primary" onClick={() => setShowSchedule(true)}>Schedule interview</Btn>
      </PageHead>
      <div className="split">
        <Card title="Scheduled Rounds" action={<span className="muted">{interviews.length} total</span>}>
          {loading ? (
            <p className="muted">Loading interviews...</p>
          ) : interviews.length === 0 ? (
            <Empty>No interviews scheduled yet. Click &quot;Schedule interview&quot; to add one.</Empty>
          ) : (
            interviews.map((interview) => (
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
            ))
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
                  value={feedbackNotes}
                  onChange={(e) => setFeedbackNotes(e.target.value)}
                  placeholder="Record technical observations and hiring recommendation..."
                />
              </Field>
              {result && <p className="toast" role="status">{result}</p>}
              <div className="row end" style={{ gap: 8 }}>
                <Btn v="danger" onClick={() => submitEval('Fail')}>Fail</Btn>
                <Btn v="primary" onClick={() => submitEval('Pass')}>Pass</Btn>
              </div>
            </>
          )}
        </Card>
      </div>

      {showSchedule && (
        <Modal title="Schedule an Interview" onClose={() => setShowSchedule(false)}>
          <form onSubmit={handleSchedule} className="form">
            <Field label="Candidate Name">
              <input value={schedForm.name} onChange={(e) => setSchedForm({ ...schedForm, name: e.target.value })} placeholder="Candidate full name" required />
            </Field>
            <Field label="Role">
              <input value={schedForm.role} onChange={(e) => setSchedForm({ ...schedForm, role: e.target.value })} required />
            </Field>
            <Field label="Date">
              <input type="date" value={schedForm.date} onChange={(e) => setSchedForm({ ...schedForm, date: e.target.value })} required />
            </Field>
            <Field label="Time">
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
