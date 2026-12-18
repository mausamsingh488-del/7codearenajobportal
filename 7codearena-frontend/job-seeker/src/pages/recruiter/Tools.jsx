import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Card, Table, Badge, Btn, Field, PageHead, Avatar, Modal } from '../../components/UI.jsx'
import { CANDIDATES } from '../../utils/recruiterData.js'
import { api } from '../../utils/api.js'

export function Assessments() {
  const [searchParams] = useSearchParams()
  const [submissions, setSubmissions] = useState([])
  const [assessments, setAssessments] = useState([])
  const [showCreate, setShowCreate] = useState(searchParams.get('create') === 'true')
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
    } catch (err) {
      console.warn('Assessments load error:', err)
    }
  }

  useEffect(() => {
    loadData()
    const interval = setInterval(loadData, 5000)
    return () => clearInterval(interval)
  }, [])

  const handleCreate = async (e) => {
    e.preventDefault()
    try {
      const created = await api.createAssessment(form)
      setAssessments(prev => [created, ...prev])
      setShowCreate(false)
      setToast(`Assessment "${created.title}" created and ready for candidates.`)
      setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setToast(`Error creating assessment: ${err.message}`)
    }
  }

  const openWithType = (typeName) => {
    setForm(prev => ({ ...prev, type: typeName, title: `${typeName} Assessment` }))
    setShowCreate(true)
  }

  const rows = submissions.map((s) => [
    <b key={'n-' + s.id}>{s.candidateName}</b>,
    s.testTitle,
    `${s.score}/${s.maxScore || 100}`,
    s.flags === 'Clean' ? <Badge tone="ok">Clean</Badge> : <Badge tone="bad">{s.flags}</Badge>,
    <Btn key={'b-' + s.id} v="sm">PDF</Btn>
  ])

  return (
    <>
      <PageHead title="Assessments" sub="Create tests, track submissions, download reports">
        <Btn v="primary" onClick={() => setShowCreate(true)}>Create assessment</Btn>
      </PageHead>
      {toast && <p className="toast" role="status">{toast}</p>}
      <div className="grid3">
        {types.map(([t, d]) => (
          <Card key={t}>
            <h2>{t}</h2>
            <p className="muted">{d}</p>
            <Btn v="sm" onClick={() => openWithType(t)}>Create</Btn>
          </Card>
        ))}
      </div>
      <div className="split">
        <Card title="Submissions">
          {rows.length ? (
            <Table cols={['Candidate', 'Test', 'Score', 'Flags', 'Report']} rows={rows} />
          ) : (
            <p className="empty">No assessment submissions recorded yet.</p>
          )}
        </Card>
        <Card title="Active Assessments">
          {assessments.length === 0 ? (
            <p className="muted">No assessments scheduled yet.</p>
          ) : (
            assessments.map(a => (
              <div className="li" key={a.id}>
                <div className="grow">
                  <b>{a.title}</b>
                  <div className="muted">{a.job} · {a.mins} mins · Due {a.deadline}</div>
                </div>
                <Badge tone="info">{a.status}</Badge>
              </div>
            ))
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
    </>
  )
}

export function Messages() {
  const [candidates, setCandidates] = useState(CANDIDATES)
  const [sel, setSel] = useState(0)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)

  const c = candidates[sel] || candidates[0]

  useEffect(() => {
    api.getCandidates().then(data => {
      if (Array.isArray(data) && data.length) setCandidates(data)
    }).catch(() => {})
  }, [])

  const loadMessages = async () => {
    if (!c?.id) return
    try {
      const data = await api.getMessages(c.id)
      if (Array.isArray(data)) setMessages(data)
    } catch (err) {
      console.warn('Messages load error:', err)
    }
  }

  useEffect(() => {
    loadMessages()
    const interval = setInterval(loadMessages, 4000)
    return () => clearInterval(interval)
  }, [c?.id])

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    const toSend = text.trim()
    setText('')
    try {
      const newMsg = await api.sendMessage(toSend, c.id, 'recruiter', 'Talent Team')
      setMessages(prev => [...prev, newMsg])
    } catch (err) {
      console.error('Send recruiter message error:', err)
    } finally {
      setSending(false)
    }
  }

  return (
    <>
      <PageHead title="Messages" sub="Talk to candidates and manage templates">
        <Btn>Templates</Btn>
      </PageHead>
      <div className="split">
        <Card title="Inbox">
          {candidates.map((x, i) => (
            <button
              key={x.id}
              className={'li pick' + (i === sel ? ' on' : '')}
              onClick={() => setSel(i)}
            >
              <Avatar name={x.name} />
              <span className="grow">
                <b>{x.name}</b>
                <span className="muted block">Re: {x.role}</span>
              </span>
            </button>
          ))}
        </Card>
        <Card title={c?.name || 'Candidate'}>
          <div className="thread">
            {messages.length === 0 ? (
              <p className="muted">No messages yet with {c?.name}.</p>
            ) : (
              messages.map((m) => (
                <p key={m.id} className={'bubble' + (m.sender === 'recruiter' ? ' me' : '')}>
                  {m.text}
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
    </>
  )
}
