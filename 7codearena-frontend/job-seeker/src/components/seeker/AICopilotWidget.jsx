import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'

export const COPILOT_STORAGE_KEY = '7ca_copilot_state_v1'
export const QUICK_PROMPTS = [
  'Find React & Node.js jobs',
  'Check my resume ATS score',
  'Generate recruiter pitch',
  'Start mock interview'
]

const MOCK_QUESTIONS = [
  {
    topic: 'React',
    question: 'In React, how does useEffect manage side effects and cleanup, and what happens if you omit or misconfigure the dependency array?',
    keywords: ['dependency', 'cleanup', 'return', 'render', 're-render', 'mount', 'unmount', 'stale', 'infinite', 'loop', 'effect', 'memory']
  },
  {
    topic: 'JavaScript',
    question: 'Explain how the JavaScript Event Loop prioritizes Microtasks (Promises) versus Macrotasks (setTimeout). What order do they run in?',
    keywords: ['call stack', 'microtask', 'macrotask', 'promise', 'queue', 'settimeout', 'async', 'await', 'before', 'event loop']
  },
  {
    topic: 'Node.js',
    question: 'How does Node.js handle thousands of concurrent I/O requests on a single thread, and when should you use Worker Threads?',
    keywords: ['non-blocking', 'async', 'libuv', 'event loop', 'cpu', 'intensive', 'worker', 'thread', 'i/o', 'single', 'block']
  }
]

const DEFAULT_COPILOT = {
  open: typeof window !== 'undefined' ? window.innerWidth >= 1024 : true,
  filterKeywords: [],
  filterLabel: '',
  mockInterview: { active: false, questionIndex: 0 },
  skills: ['React', 'JavaScript', 'Node.js', 'SQL', 'CSS', 'Git'],
  missingSkills: ['TypeScript', 'Docker', 'Next.js', 'System Design'],
  atsScore: 86,
  messages: [
    {
      id: 'welcome-1',
      sender: 'ai',
      type: 'text',
      text: 'Hi Candidate! I am **7CodeArena AI Copilot** (86% ATS Score synced). Try a quick prompt below for job matches, ATS audits, tailored recruiter pitches, or mock interviews!'
    }
  ]
}

export function loadCopilotState() {
  try {
    const raw = localStorage.getItem(COPILOT_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      return {
        ...DEFAULT_COPILOT,
        ...parsed,
        mockInterview: { ...DEFAULT_COPILOT.mockInterview, ...(parsed.mockInterview || {}) }
      }
    }
  } catch {}
  return { ...DEFAULT_COPILOT }
}

export function saveCopilotState(next) {
  try {
    localStorage.setItem(COPILOT_STORAGE_KEY, JSON.stringify(next))
  } catch {}
  window.dispatchEvent(new CustomEvent('7ca-copilot-sync', { detail: next }))
}

export function buildCopilotReply(rawText, copilotState, jobs = [], profile = null) {
  const lower = rawText.toLowerCase()
  const userSkills = (profile?.skills?.length ? profile.skills : copilotState.skills) || DEFAULT_COPILOT.skills
  const nextMock = { ...copilotState.mockInterview }
  let filterKeywords = copilotState.filterKeywords || []
  let filterLabel = copilotState.filterLabel || ''

  const isNewCommand =
    lower.includes('find ') ||
    lower.includes('ats') ||
    lower.includes('resume') ||
    lower.includes('pitch') ||
    lower.includes('cover letter') ||
    lower.includes('stop interview') ||
    lower.includes('end interview')

  if (lower.includes('stop interview') || lower.includes('end interview')) {
    nextMock.active = false
    return {
      reply: {
        id: 'ai-' + Date.now(),
        sender: 'ai',
        type: 'text',
        text: 'Mock interview ended! Click **"Start mock interview"** anytime to practice another technical question.'
      },
      nextMock,
      filterKeywords,
      filterLabel
    }
  }

  if (nextMock.active && !isNewCommand && !lower.includes('start mock interview') && !lower.includes('next question')) {
    const qObj = MOCK_QUESTIONS[nextMock.questionIndex % MOCK_QUESTIONS.length]
    const words = rawText.trim().split(/\s+/).length
    const hits = qObj.keywords.filter(kw => lower.includes(kw))
    const score = Math.min(10, Math.max(3, 4 + Math.min(4, hits.length) + (words >= 18 ? 2 : words >= 8 ? 1 : 0)))
    nextMock.active = false
    nextMock.questionIndex = (nextMock.questionIndex + 1) % MOCK_QUESTIONS.length
    const feedback = score >= 8
      ? `Strong technical answer! You covered **${hits.slice(0, 3).join(', ') || qObj.topic + ' fundamentals'}**. Add a concise production edge case for a 10/10.`
      : `Good start (${words} words). Include key terms like **${qObj.keywords.slice(0, 4).join(', ')}** to strengthen your explanation.`
    return {
      reply: {
        id: 'ai-' + Date.now(),
        sender: 'ai',
        type: 'interview_eval',
        topic: qObj.topic,
        score,
        feedback
      },
      nextMock,
      filterKeywords,
      filterLabel
    }
  }

  if (lower.includes('mock interview') || lower.includes('interview') || lower.includes('next question')) {
    const qObj = MOCK_QUESTIONS[nextMock.questionIndex % MOCK_QUESTIONS.length]
    nextMock.active = true
    return {
      reply: {
        id: 'ai-' + Date.now(),
        sender: 'ai',
        type: 'interview_question',
        topic: qObj.topic,
        question: qObj.question
      },
      nextMock,
      filterKeywords,
      filterLabel
    }
  }

  if (lower.includes('ats') || lower.includes('resume') || lower.includes('skill gap') || lower.includes('score')) {
    return {
      reply: {
        id: 'ai-' + Date.now(),
        sender: 'ai',
        type: 'ats_audit',
        score: copilotState.atsScore || 86,
        strongSkills: userSkills.slice(0, 5),
        missingKeywords: (copilotState.missingSkills || DEFAULT_COPILOT.missingSkills).slice(0, 4)
      },
      nextMock,
      filterKeywords,
      filterLabel
    }
  }

  if (lower.includes('pitch') || lower.includes('cover letter') || lower.includes('message')) {
    const targetJob = jobs.find(j => lower.includes((j.title || '').toLowerCase()) || lower.includes((j.company || '').toLowerCase())) || jobs[0] || {
      title: 'Frontend Engineer',
      company: 'Northwind Labs',
      pay: '₹6–8 LPA',
      match: 92
    }
    const candidateName = profile?.name || 'Aarav Mehta'
    const pitch = `Hi ${targetJob.company} Hiring Team,\n\nI'm ${candidateName}, a Software Engineer specializing in ${userSkills.slice(0, 3).join(', ')}. I noticed your ${targetJob.title} opening (${targetJob.pay || 'INR Competitive'}) and achieved a ${targetJob.match || 90}% skill match.\n\nI've shipped production React & Node.js applications and would love to contribute to your engineering team!\n\nBest regards,\n${candidateName}`
    return {
      reply: {
        id: 'ai-' + Date.now(),
        sender: 'ai',
        type: 'pitch',
        role: `${targetJob.title} @ ${targetJob.company}`,
        pitch
      },
      nextMock,
      filterKeywords,
      filterLabel
    }
  }

  const knownKeywords = ['react', 'node', 'node.js', 'javascript', 'sql', 'remote', 'hybrid', 'intern', 'internship', 'python', 'typescript', 'frontend', 'backend', 'full stack']
  const extracted = knownKeywords.filter(k => lower.includes(k))
  if (extracted.length > 0 || lower.includes('job') || lower.includes('find') || lower.includes('match')) {
    const searchTerms = extracted.length > 0 ? extracted : ['react', 'node.js']
    filterKeywords = searchTerms
    filterLabel = searchTerms.map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' + ')
    const matched = jobs.filter(j =>
      searchTerms.some(kw =>
        (j.title || '').toLowerCase().includes(kw) ||
        (j.company || '').toLowerCase().includes(kw) ||
        (j.mode || '').toLowerCase().includes(kw) ||
        (j.type || '').toLowerCase().includes(kw) ||
        (j.skills || []).some(sk => sk.toLowerCase().includes(kw))
      )
    )
    const topJobs = (matched.length ? matched : jobs).slice(0, 3)
    return {
      reply: {
        id: 'ai-' + Date.now(),
        sender: 'ai',
        type: 'job_cards',
        summary: `Found **${topJobs.length} top matches** for **${filterLabel}** (synced with Smart Matches):`,
        jobs: topJobs
      },
      nextMock,
      filterKeywords,
      filterLabel
    }
  }

  return {
    reply: {
      id: 'ai-' + Date.now(),
      sender: 'ai',
      type: 'text',
      text: 'Try asking me to **"Find React & Node.js jobs"**, **"Check my resume ATS score"**, **"Generate recruiter pitch"**, or **"Start mock interview"**!'
    },
    nextMock,
    filterKeywords,
    filterLabel
  }
}

export function CopilotThread({
  copilotState,
  onSendPrompt,
  apps = [],
  onApplyJob,
  onAddSkill
}) {
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [copilotState.messages.length])

  const submit = (e) => {
    e.preventDefault()
    if (!input.trim()) return
    onSendPrompt(input.trim())
    setInput('')
  }

  const handleCopy = (id, text) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {})
    }
    setCopiedId(id)
    setTimeout(() => setCopiedId(''), 1800)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div style={{ flex: 1, overflowY: 'auto', padding: 14, background: '#F9FAFB', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {copilotState.messages.map((msg) => {
          if (msg.sender === 'user') {
            return (
              <div key={msg.id} style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <div style={{ maxWidth: '85%', background: '#3B1835', color: '#FFFFFF', padding: '9px 12px', borderRadius: '14px 14px 4px 14px', fontSize: 12.5, lineHeight: 1.45 }}>
                  {msg.text}
                </div>
              </div>
            )
          }

          if (msg.type === 'job_cards') {
            return (
              <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: '96%' }}>
                <div style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', padding: '9px 12px', borderRadius: '14px 14px 14px 4px', fontSize: 12.5, color: '#344054' }}>
                  {msg.summary.replace(/\*\*/g, '')}
                </div>
                {(msg.jobs || []).map((j) => {
                  const applied = apps.some(a => a.jobId === j.id)
                  return (
                    <div key={j.id} style={{ background: '#FFFFFF', border: '1px solid #E5E7EB', borderRadius: 12, padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 12.5, color: '#101828' }}>{j.title}</div>
                          <div style={{ fontSize: 11.5, color: '#667085' }}>{j.company} · {j.loc || j.location} · {j.pay}</div>
                        </div>
                        <span className="rc-badge ok" style={{ fontSize: 10.5 }}>{j.matchScore || j.match || 88}% fit</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className={`rc-btn sm ${applied ? '' : 'primary'}`}
                          style={{ flex: 1, fontSize: 11.5 }}
                          onClick={() => !applied && onApplyJob && onApplyJob(j)}
                        >
                          {applied ? '✓ Applied' : '1-Click Apply'}
                        </button>
                        <button
                          type="button"
                          className="rc-btn sm"
                          style={{ fontSize: 11.5 }}
                          onClick={() => navigate(`/jobs?q=${encodeURIComponent(j.title)}`)}
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          }

          if (msg.type === 'ats_audit') {
            return (
              <div key={msg.id} style={{ background: '#FFFFFF', border: '1px solid #BAE6FD', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, maxWidth: '96%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 12.5, color: '#101828' }}>Instant ATS &amp; Skill Gap Audit</strong>
                  <span className="rc-badge ok">{msg.score}/100</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {(msg.strongSkills || []).map(s => (
                    <span key={s} className="rc-badge ok" style={{ fontSize: 10.5 }}>✓ {s}</span>
                  ))}
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#B54708' }}>Missing Keywords (click to add):</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {(msg.missingKeywords || []).map(k => (
                    <button
                      key={k}
                      type="button"
                      className="rc-skill-chip"
                      style={{ fontSize: 10.5, cursor: 'pointer' }}
                      onClick={() => onAddSkill && onAddSkill(k)}
                    >
                      + {k}
                    </button>
                  ))}
                </div>
                <button type="button" className="rc-btn sm primary" onClick={() => navigate('/resume-studio')}>
                  Open Resume Studio &amp; ATS
                </button>
              </div>
            )
          }

          if (msg.type === 'pitch') {
            return (
              <div key={msg.id} style={{ background: '#FFFFFF', border: '1px solid #E9D5E6', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, maxWidth: '96%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 12, color: '#3B1835' }}>Pitch: {msg.role}</strong>
                  <button
                    type="button"
                    className="rc-btn sm primary"
                    style={{ fontSize: 11 }}
                    onClick={() => handleCopy(msg.id, msg.pitch)}
                  >
                    {copiedId === msg.id ? 'Copied!' : 'Copy'}
                  </button>
                </div>
                <div style={{ background: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 10, padding: 10, fontSize: 11.5, color: '#344054', whiteSpace: 'pre-line', lineHeight: 1.45 }}>
                  {msg.pitch}
                </div>
              </div>
            )
          }

          if (msg.type === 'interview_question') {
            return (
              <div key={msg.id} style={{ background: '#FFFFFF', border: '1px solid #BAE6FD', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 6, maxWidth: '96%' }}>
                <span className="rc-badge info" style={{ alignSelf: 'flex-start', fontSize: 10.5 }}>Mock Interview · {msg.topic}</span>
                <div style={{ fontSize: 12.5, fontWeight: 650, color: '#101828', lineHeight: 1.45 }}>{msg.question}</div>
                <div style={{ fontSize: 11, color: '#667085' }}>Type your answer below for instant /10 scoring.</div>
              </div>
            )
          }

          if (msg.type === 'interview_eval') {
            return (
              <div key={msg.id} style={{ background: '#FFFFFF', border: '1px solid #A7F3D0', borderRadius: 14, padding: 12, display: 'flex', flexDirection: 'column', gap: 8, maxWidth: '96%' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: 12.5 }}>Evaluation ({msg.topic})</strong>
                  <span className="rc-badge ok">{msg.score}/10</span>
                </div>
                <div style={{ fontSize: 12, color: '#344054', lineHeight: 1.45 }}>{msg.feedback.replace(/\*\*/g, '')}</div>
                <button type="button" className="rc-btn sm primary" onClick={() => onSendPrompt('Next mock interview question')}>
                  Next Question
                </button>
              </div>
            )
          }

          return (
            <div key={msg.id} style={{ display: 'flex', justifyContent: 'flex-start' }}>
              <div style={{ maxWidth: '92%', background: '#FFFFFF', border: '1px solid #E5E7EB', padding: '9px 12px', borderRadius: '14px 14px 14px 4px', fontSize: 12.5, color: '#344054', lineHeight: 1.45 }}>
                {msg.text.replace(/\*\*/g, '')}
              </div>
            </div>
          )
        })}
        <div ref={bottomRef} />
      </div>

      <div style={{ padding: 10, background: '#FFFFFF', borderTop: '1px solid #E5E7EB', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onSendPrompt(p)}
              style={{
                padding: '4px 9px',
                borderRadius: 999,
                background: '#FAF5F9',
                border: '1px solid #E7CEE0',
                color: '#3B1835',
                fontSize: 11,
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              {p}
            </button>
          ))}
        </div>
        <form onSubmit={submit} style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask AI for jobs, ATS, pitch, interview..."
            style={{
              flex: 1,
              fontSize: 12.5,
              padding: '8px 11px',
              borderRadius: 10,
              border: '1px solid #D0D5DD',
              background: '#F9FAFB',
              outline: 'none'
            }}
          />
          <button
            type="submit"
            className="rc-btn sm primary"
            style={{ background: '#3B1835', borderColor: '#3B1835', color: '#FFFFFF', padding: '8px 13px' }}
          >
            Send
          </button>
        </form>
      </div>
    </div>
  )
}

export default function AICopilotWidget({ jobs = [], apps = [], apply, profile }) {
  const navigate = useNavigate()
  const [copilotState, setCopilotState] = useState(loadCopilotState)

  useEffect(() => {
    const onSync = (e) => {
      if (e.detail) setCopilotState(e.detail)
    }
    window.addEventListener('7ca-copilot-sync', onSync)
    return () => window.removeEventListener('7ca-copilot-sync', onSync)
  }, [])

  const updateAndSync = (updater) => {
    setCopilotState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      saveCopilotState(next)
      return next
    })
  }

  const handleSendPrompt = (text) => {
    const userMsg = { id: 'u-' + Date.now(), sender: 'user', type: 'text', text }
    const withUser = {
      ...copilotState,
      messages: [...copilotState.messages, userMsg]
    }
    const { reply, nextMock, filterKeywords, filterLabel } = buildCopilotReply(text, withUser, jobs, profile)
    const nextState = {
      ...withUser,
      mockInterview: nextMock,
      filterKeywords,
      filterLabel,
      messages: [...withUser.messages, reply]
    }
    updateAndSync(nextState)
  }

  const handleAddSkill = (skill) => {
    updateAndSync((prev) => ({
      ...prev,
      skills: prev.skills.includes(skill) ? prev.skills : [...prev.skills, skill],
      missingSkills: prev.missingSkills.filter(s => s !== skill),
      atsScore: Math.min(98, (prev.atsScore || 86) + 3)
    }))
  }

  if (!copilotState.open) {
    return (
      <button
        type="button"
        onClick={() => updateAndSync(prev => ({ ...prev, open: true }))}
        aria-label="Open 7C AI Assistant"
        style={{
          position: 'fixed',
          bottom: 84,
          right: 16,
          zIndex: 2147483647,
          maxWidth: 'calc(100vw - 32px)',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '10px 16px',
          borderRadius: 999,
          background: '#3B1835',
          color: '#FFFFFF',
          border: 'none',
          boxShadow: '0 14px 30px rgba(59,24,53,0.28)',
          cursor: 'pointer',
          fontWeight: 700,
          fontSize: 12.5
        }}
      >
        <span style={{ width: 24, height: 24, borderRadius: 999, background: 'rgba(255,255,255,0.16)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11 }}>7C</span>
        <span>7C AI Assistant</span>
      </button>
    )
  }

  return (
    <aside
      aria-label="7C AI Assistant"
      style={{
        position: 'fixed',
        bottom: 84,
        right: 16,
        zIndex: 2147483647,
        width: 'min(380px, calc(100vw - 32px))',
        height: 'min(500px, calc(100vh - 112px))',
        background: '#FFFFFF',
        border: '1px solid #E5E7EB',
        borderRadius: 18,
        boxShadow: '0 22px 48px rgba(15,23,42,0.22)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      <div style={{ background: 'linear-gradient(135deg, #3B1835 0%, #58254F 100%)', color: '#FFFFFF', padding: '11px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span style={{ width: 30, height: 30, borderRadius: 9, background: 'rgba(255,255,255,0.16)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 12 }}>7C</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 750 }}>7C AI Assistant</div>
            <div style={{ fontSize: 10.5, opacity: 0.8 }}>Synced with Smart Matches AI</div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            type="button"
            onClick={() => navigate('/smart-matches')}
            title="Open Split-View"
            style={{ background: 'rgba(255,255,255,0.14)', border: 'none', color: '#FFFFFF', borderRadius: 7, padding: '4px 8px', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
          >
            Split View
          </button>
          <button
            type="button"
            onClick={() => updateAndSync(prev => ({ ...prev, open: false }))}
            aria-label="Minimize 7C AI Assistant"
            style={{ background: 'rgba(255,255,255,0.14)', border: 'none', color: '#FFFFFF', borderRadius: 7, width: 26, height: 26, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
          >
            −
          </button>
        </div>
      </div>

      <CopilotThread
        copilotState={copilotState}
        onSendPrompt={handleSendPrompt}
        apps={apps}
        onApplyJob={(job) => apply && apply(job, {})}
        onAddSkill={handleAddSkill}
      />
    </aside>
  )
}
