import { useState, useEffect } from 'react'
import { Card, Table, Badge, Btn, Field, PageHead, Avatar } from '../../components/ui.jsx'
import { CANDIDATES } from '../../recruiterData.js'
import { api } from '../../api.js'

export function Assessments() {
  const [submissions, setSubmissions] = useState([])
  const types = [
    ['Coding (IDE)', 'Live code with automated test cases'],
    ['Technical MCQ', 'Question bank with negative marking'],
    ['Aptitude', 'Logical reasoning and English']
  ]

  const loadSubmissions = async () => {
    try {
      const data = await api.getSubmissions()
      if (Array.isArray(data)) setSubmissions(data)
    } catch (err) {
      console.warn('Submissions load error:', err)
    }
  }

  useEffect(() => {
    loadSubmissions()
    const interval = setInterval(loadSubmissions, 5000)
    return () => clearInterval(interval)
  }, [])

  const rows = submissions.length
    ? submissions.map((s) => [
        <b key={'n-' + s.id}>{s.candidateName}</b>,
        s.testTitle,
        `${s.score}/${s.maxScore || 100}`,
        s.flags === 'Clean' ? <Badge tone="ok">Clean</Badge> : <Badge tone="bad">{s.flags}</Badge>,
        <Btn key={'b-' + s.id} v="sm">PDF</Btn>
      ])
    : CANDIDATES.slice(0, 4).map((c, i) => [
        <b key={c.id}>{c.name}</b>,
        'Coding round',
        c.ai + '/100',
        i === 2 ? <Badge tone="bad">Tab switch ×3</Badge> : <Badge tone="ok">Clean</Badge>,
        <Btn key={'b-' + c.id} v="sm">PDF</Btn>
      ])

  return (
    <>
      <PageHead title="Assessments" sub="Create tests, track submissions, download reports">
        <Btn v="primary">Create assessment</Btn>
      </PageHead>
      <div className="grid3">
        {types.map(([t, d]) => (
          <Card key={t}>
            <h2>{t}</h2>
            <p className="muted">{d}</p>
            <Btn v="sm">Create</Btn>
          </Card>
        ))}
      </div>
      <div className="split">
        <Card title="Submissions">
          <Table cols={['Candidate', 'Test', 'Score', 'Flags', 'Report']} rows={rows} />
        </Card>
        <Card title="Test settings">
          <div className="form one">
            <Field label="Duration (minutes)"><input defaultValue="60" type="number" /></Field>
            <Field label="Total marks"><input defaultValue="100" type="number" /></Field>
            <Field label="Passing cutoff"><input defaultValue="40" type="number" /></Field>
            <Field label="Negative marking"><input defaultValue="0.25" /></Field>
          </div>
        </Card>
      </div>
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
      const newMsg = await api.sendMessage(toSend, c.id)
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
