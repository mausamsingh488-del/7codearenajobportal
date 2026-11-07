import { useEffect, useState } from 'react'
import { Card, PageHead, Tabs, Status, Btn, Empty, Table } from '../components/ui.jsx'
import { ASSESS, QUESTIONS } from '../data.js'
import { api } from '../api.js'

function Workspace({ t, onExit }) {
  const [left, setLeft] = useState(t.mins * 60)
  const [i, setI] = useState(0)
  const [ans, setAns] = useState({})
  const [mark, setMark] = useState({})
  const [confirm, setConfirm] = useState(false)
  const [done, setDone] = useState(false)
  const [result, setResult] = useState(null)

  useEffect(() => {
    if (done) return
    const id = setInterval(() => setLeft((l) => (l > 0 ? l - 1 : 0)), 1000)
    return () => clearInterval(id)
  }, [done])

  const q = QUESTIONS[i] || QUESTIONS[0]
  const mm = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0')

  const handleSubmit = async () => {
    setDone(true)
    setConfirm(false)
    try {
      const res = await api.submitAssessment(t.id, ans, 0)
      setResult(res)
    } catch (err) {
      console.error('Submit assessment error:', err)
    }
  }

  if (done || left === 0) {
    return (
      <Card title="Submitted">
        <p className="toast" role="status">
          Your answers are submitted. {result ? `Score: ${result.score}% (${result.correctCount}/${result.total} correct).` : 'Results appear here once the employer releases them.'}
        </p>
        <p className="muted">Retake policy: this test allows 1 attempt.</p>
        <Btn v="primary" onClick={onExit}>Back to assessments</Btn>
      </Card>
    )
  }

  return (
    <Card title={t.title} action={<span className="timer" role="timer" aria-label="Time left">{mm}</span>}>
      <p className="muted">Privacy notice: tab switches may be recorded for this proctored test.</p>
      <div className="row wrap">
        {QUESTIONS.map((x, k) => (
          <button
            key={k}
            aria-label={'Question ' + (k + 1)}
            className={'dot-q' + (k === i ? ' on' : '') + (ans[k] !== undefined ? ' ans' : '')}
            onClick={() => setI(k)}
          >
            {k + 1}{mark[k] ? '*' : ''}
          </button>
        ))}
      </div>
      <h3>Question {i + 1}. {q.q}</h3>
      <fieldset className="opts">
        <legend className="sr">Choose one answer</legend>
        {q.o.map((o, k) => (
          <label key={o} className="opt">
            <input
              type="radio"
              name="q"
              checked={ans[i] === k}
              onChange={() => setAns({ ...ans, [i]: k })}
            />
            {o}
          </label>
        ))}
      </fieldset>
      <div className="row wrap between">
        <Btn onClick={() => setMark({ ...mark, [i]: !mark[i] })}>
          {mark[i] ? 'Unmark review' : 'Mark for review'}
        </Btn>
        <div className="row">
          <Btn disabled={i === 0} onClick={() => setI(i - 1)}>Previous</Btn>
          {i < QUESTIONS.length - 1 ? (
            <Btn onClick={() => setI(i + 1)}>Save and next</Btn>
          ) : (
            <Btn v="primary" onClick={() => setConfirm(true)}>Submit test</Btn>
          )}
        </div>
      </div>
      {confirm && (
        <div className="toast" role="alertdialog">
          Submit now? You answered {Object.keys(ans).length} of {QUESTIONS.length}. You cannot change answers later.{' '}
          <Btn v="sm" onClick={() => setConfirm(false)}>Keep working</Btn>{' '}
          <Btn v="sm primary" onClick={handleSubmit}>Yes, submit</Btn>
        </div>
      )}
    </Card>
  )
}

export function Assessments() {
  const [tab, setTab] = useState('All')
  const [run, setRun] = useState(null)
  const [assessList, setAssessList] = useState(ASSESS)

  const loadAssessments = async () => {
    try {
      const data = await api.getAssessments()
      if (Array.isArray(data)) setAssessList(data)
    } catch (err) {
      console.warn('Assessments load error:', err)
    }
  }

  useEffect(() => {
    loadAssessments()
  }, [])

  const list = assessList.filter((a) => tab === 'All' || a.status === tab)

  if (run) {
    return (
      <>
        <PageHead title="Assessment" sub="Answer all questions before the timer ends" />
        <Workspace t={run} onExit={() => { setRun(null); loadAssessments() }} />
      </>
    )
  }

  return (
    <>
      <PageHead title="Assessments" sub="Tests assigned by employers" />
      <Card>
        <Tabs items={['All', 'Assigned', 'Not Started', 'Evaluated']} value={tab} onChange={setTab} />
        {list.length ? (
          list.map((a) => (
            <div className="li" key={a.id}>
              <div className="grow">
                <b>{a.title}</b>
                <div className="muted">{a.employer} · {a.job} · {a.mins} min · Attempts {a.attempts}</div>
                <div className="muted">Deadline {a.deadline}</div>
              </div>
              <Status s={a.status} />
              {a.status === 'Evaluated' ? (
                <Btn v="sm">View result</Btn>
              ) : (
                <Btn v="sm primary" onClick={() => setRun(a)}>Start</Btn>
              )}
            </div>
          ))
        ) : (
          <Empty>No assessments in this group.</Empty>
        )}
      </Card>
    </>
  )
}

export function Interviews() {
  const [tab, setTab] = useState('Upcoming')
  const [interviews, setInterviews] = useState([])
  const [st, setSt] = useState('Scheduled')

  useEffect(() => {
    api.getInterviews().then((data) => {
      if (Array.isArray(data) && data.length) {
        setInterviews(data)
        setSt(data[0].status || 'Scheduled')
      }
    }).catch(() => {})
  }, [])

  const updateStatus = (newSt) => {
    setSt(newSt)
    if (interviews[0]?.id) {
      api.updateInterview(interviews[0].id, { status: newSt }).catch(() => {})
    }
  }

  return (
    <>
      <PageHead title="Interviews" sub="Schedules, meeting details and updates" />
      <Card>
        <Tabs items={['Upcoming', 'Completed', 'Cancelled']} value={tab} onChange={setTab} />
        {tab === 'Upcoming' ? (
          <div className="stack">
            <div className="row between wrap">
              <div>
                <h3>Frontend Engineer · Round 2 (Technical)</h3>
                <p className="muted">Northwind Labs</p>
              </div>
              <Status s={st} />
            </div>
            <Table
              cols={['Date', 'Time', 'Mode', 'Duration']}
              rows={[['08 Nov 2026', '3:00 PM IST', 'Video call', '45 min']]}
            />
            <p><b>Prepare:</b> Be ready to share your screen. Keep your resume and ID handy.</p>
            <div className="row wrap">
              <Btn v="primary" onClick={() => updateStatus('Confirmed')}>Confirm attendance</Btn>
              <Btn onClick={() => updateStatus('Rescheduled')}>Request reschedule</Btn>
              <Btn>Add to calendar</Btn>
              <Btn>Join link (available 10 min before)</Btn>
            </div>
          </div>
        ) : (
          <Empty>No {tab.toLowerCase()} interviews. Results appear here when the employer releases them.</Empty>
        )}
      </Card>
    </>
  )
}
