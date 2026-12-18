import { useState, useEffect } from 'react'
import { useOutletContext, useSearchParams } from 'react-router-dom'
import { Card, Tabs, Table, Badge, Btn, Field, PageHead, Modal } from '../../components/UI.jsx'
import { INTERVIEWS } from '../../utils/recruiterData.js'
import { api } from '../../utils/api.js'

const STAGES = ['Assessment pending', 'Interview scheduled', 'Final selected', 'Offer released']
const EVALUATION_CRITERIA = ['Problem solving', 'Code quality', 'Communication', 'System design']

/* ==========================================================================
   Shortlisted Candidates View
   ========================================================================== */

export function Shortlisted() {
  const { candidates } = useOutletContext()
  const [stageTab, setStageTab] = useState('All')

  const candidateRows = candidates
    .filter((candidate) => candidate.ai > 70)
    .map((candidate, index) => ({ candidate, stage: STAGES[index % 4] }))
    .filter((entry) => stageTab === 'All' || entry.stage === stageTab)
    .map(({ candidate, stage }) => [
      <input key={'cb-' + candidate.id} type="checkbox" aria-label={'Compare ' + candidate.name} />,
      <b key={'n-' + candidate.id}>{candidate.name}</b>,
      candidate.role,
      candidate.ai + '%',
      <Badge key={'b-' + candidate.id} tone="info">
        {stage}
      </Badge>,
      <div key={'a-' + candidate.id} className="row">
        <Btn v="sm">Advance</Btn>
        <Btn v="sm">Demote</Btn>
      </div>
    ])

  return (
    <>
      <PageHead title="Shortlisted" sub="Candidates moving through your evaluation rounds">
        <Btn>Compare selected</Btn>
      </PageHead>
      <Card>
        <Tabs items={['All', ...STAGES]} value={stageTab} onChange={setStageTab} />
        <Table cols={['', 'Candidate', 'Role', 'AI match', 'Stage', 'Actions']} rows={candidateRows} />
      </Card>
    </>
  )
}

/* ==========================================================================
   Interviews & Evaluation Scorecard View
   ========================================================================== */

export function Interviews() {
  const [searchParams] = useSearchParams()
  const [interviews, setInterviews] = useState(INTERVIEWS)
  const [score, setScore] = useState({})
  const [result, setResult] = useState('')
  const [showSchedule, setShowSchedule] = useState(searchParams.get('schedule') === 'true')
  const [schedForm, setSchedForm] = useState({
    name: 'Aarav Mehta',
    role: 'Frontend Engineer',
    time: '04:00 PM',
    date: 'Tomorrow',
    round: 'Technical Round 2',
    mode: 'Online'
  })

  const loadInterviews = async () => {
    try {
      const data = await api.getInterviews()
      if (Array.isArray(data) && data.length) setInterviews(data)
    } catch (err) {
      console.warn('Interviews load error:', err)
    }
  }

  useEffect(() => {
    loadInterviews()
  }, [])

  const handleSchedule = async () => {
    try {
      const newInterview = await api.scheduleInterview(schedForm)
      setInterviews(prev => [newInterview, ...prev])
      setShowSchedule(false)
      setResult('Interview scheduled and invitation sent to ' + schedForm.name)
    } catch (err) {
      console.error('Schedule interview error:', err)
    }
  }

  const submitEval = async (decision) => {
    setResult(`Result submitted: ${decision}`)
    try {
      if (interviews[0]?.id) {
        await api.updateInterview(interviews[0].id, {
          status: decision === 'Pass' ? 'Completed' : 'Cancelled',
          score,
          decision
        })
      }
    } catch (err) {
      console.error('Evaluation submit error:', err)
    }
  }

  return (
    <>
      <PageHead title="Interviews" sub="Schedule, run and score every round">
        <Btn v="primary" onClick={() => setShowSchedule(true)}>Schedule interview</Btn>
      </PageHead>
      <div className="split">
        <Card title="Today" action={<span className="muted">Upcoming · Completed · Cancelled</span>}>
          {interviews.map((interview) => (
            <div className="li" key={interview.id || interview.time}>
              <b className="time">{interview.time}</b>
              <div className="grow">
                <b>{interview.name}</b>
                <div className="muted">
                  {interview.round} · {interview.role}
                </div>
              </div>
              <Btn v="sm">{interview.mode === 'Online' ? 'Join link' : 'Venue'}</Btn>
            </div>
          ))}
        </Card>
        <Card title="Evaluation · Aarav Mehta">
          {EVALUATION_CRITERIA.map((criterion) => (
            <div className="rate" key={criterion}>
              <span>{criterion}</span>
              <div className="row">
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button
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
          <Field label="Feedback notes" wide><textarea rows="3" placeholder="Candidate demonstrated strong knowledge of React hooks..." /></Field>
          {result && <p className="toast" role="status">{result}</p>}
          <div className="row end">
            <Btn v="danger" onClick={() => submitEval('Fail')}>Fail</Btn>
            <Btn v="primary" onClick={() => submitEval('Pass')}>Pass</Btn>
          </div>
        </Card>
      </div>

      {showSchedule && (
        <Modal title="Schedule an Interview" onClose={() => setShowSchedule(false)}>
          <div className="form">
            <Field label="Candidate Name">
              <input value={schedForm.name} onChange={(e) => setSchedForm({ ...schedForm, name: e.target.value })} />
            </Field>
            <Field label="Role">
              <input value={schedForm.role} onChange={(e) => setSchedForm({ ...schedForm, role: e.target.value })} />
            </Field>
            <Field label="Date">
              <input value={schedForm.date} onChange={(e) => setSchedForm({ ...schedForm, date: e.target.value })} />
            </Field>
            <Field label="Time">
              <input value={schedForm.time} onChange={(e) => setSchedForm({ ...schedForm, time: e.target.value })} />
            </Field>
            <Field label="Round Type">
              <select value={schedForm.round} onChange={(e) => setSchedForm({ ...schedForm, round: e.target.value })}>
                <option>Round 1 · Video</option>
                <option>Round 2 · Technical</option>
                <option>Round 3 · System Design</option>
                <option>HR Final Round</option>
              </select>
            </Field>
            <Field label="Mode">
              <select value={schedForm.mode} onChange={(e) => setSchedForm({ ...schedForm, mode: e.target.value })}>
                <option>Online</option>
                <option>Office</option>
              </select>
            </Field>
          </div>
          <div className="row end" style={{ marginTop: 14 }}>
            <Btn onClick={() => setShowSchedule(false)}>Cancel</Btn>
            <Btn v="primary" onClick={handleSchedule}>Confirm & Schedule</Btn>
          </div>
        </Modal>
      )}
    </>
  )
}
