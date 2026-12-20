import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Card, Table, Badge, Btn, Field, PageHead, Avatar, Modal, Empty } from '../../components/UI.jsx'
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

  const submissionRows = submissions.map((submission) => [
    <b key={'n-' + submission.id}>{submission.candidateName}</b>,
    submission.testTitle,
    `${submission.score}/${submission.maxScore || 100}`,
    submission.flags === 'Clean' ? (
      <Badge tone="ok">Clean</Badge>
    ) : (
      <Badge tone="bad">{submission.flags}</Badge>
    ),
    <Btn key={'b-' + submission.id} v="sm">
      PDF
    </Btn>
  ])

  return (
    <>
      <PageHead title="Assessments" sub="Create tests, track submissions, download reports">
        <Btn v="primary" onClick={() => setShowCreate(true)}>
          Create assessment
        </Btn>
      </PageHead>
      {toast && (
        <p className="toast" role="status">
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
        <Card title="Submissions">
          {submissionRows.length ? (
            <Table cols={['Candidate', 'Test', 'Score', 'Flags', 'Report']} rows={submissionRows} />
          ) : (
            <p className="empty">No assessment submissions recorded yet.</p>
          )}
        </Card>
        <Card title="Active Assessments">
          {assessments.length === 0 ? (
            <p className="muted">No assessments scheduled yet.</p>
          ) : (
            assessments.map((assessment) => (
              <div className="li" key={assessment.id}>
                <div className="grow">
                  <b>{assessment.title}</b>
                  <div className="muted">
                    {assessment.job} · {assessment.mins} mins · Due {assessment.deadline}
                  </div>
                </div>
                <Badge tone="info">{assessment.status}</Badge>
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
  const [candidates, setCandidates] = useState([])
  const [loading, setLoading] = useState(true)
  const [sel, setSel] = useState(0)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)

  const selectedCandidate = candidates[sel] || candidates[0] || null

  useEffect(() => {
    api
      .getCandidates()
      .then((data) => {
        if (Array.isArray(data)) setCandidates(data)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const loadMessages = async () => {
    if (!selectedCandidate?.id) return
    try {
      const data = await api.getMessages(selectedCandidate.id)
      if (Array.isArray(data)) setMessages(data)
    } catch (err) {
      console.warn('Messages load error:', err)
    }
  }

  useEffect(() => {
    loadMessages()
    const interval = setInterval(loadMessages, 4000)
    return () => clearInterval(interval)
  }, [selectedCandidate?.id])

  const handleSend = async () => {
    if (!text.trim() || sending) return
    setSending(true)
    const toSend = text.trim()
    setText('')
    try {
      const newMsg = await api.sendMessage(toSend, selectedCandidate.id, 'recruiter', 'Talent Team')
      setMessages((prev) => [...prev, newMsg])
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
          {loading ? (
            <p className="muted">Loading candidate conversations...</p>
          ) : candidates.length === 0 ? (
            <Empty>No candidates in workspace yet.</Empty>
          ) : candidates.map((candidate, index) => (
            <button
              key={candidate.id}
              className={'li pick' + (index === sel ? ' on' : '')}
              onClick={() => setSel(index)}
            >
              <Avatar name={candidate.name} />
              <span className="grow">
                <b>{candidate.name}</b>
                <span className="muted block">Re: {candidate.role}</span>
              </span>
            </button>
          ))}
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
    </>
  )
}
