import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'

/* ==========================================================================
   Constants & Mock Interview Bank
   ========================================================================== */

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
    question:
      'In React, how does useEffect manage side effects and cleanup, and what happens if you omit or misconfigure the dependency array?',
    keywords: [
      'dependency',
      'cleanup',
      'return',
      'render',
      're-render',
      'mount',
      'unmount',
      'stale',
      'infinite',
      'loop',
      'effect',
      'memory'
    ]
  },
  {
    topic: 'JavaScript',
    question:
      'Explain how the JavaScript Event Loop prioritizes Microtasks (Promises) versus Macrotasks (setTimeout). What order do they run in?',
    keywords: [
      'call stack',
      'microtask',
      'macrotask',
      'promise',
      'queue',
      'settimeout',
      'async',
      'await',
      'before',
      'event loop'
    ]
  },
  {
    topic: 'Node.js',
    question:
      'How does Node.js handle thousands of concurrent I/O requests on a single thread, and when should you use Worker Threads?',
    keywords: [
      'non-blocking',
      'async',
      'libuv',
      'event loop',
      'cpu',
      'intensive',
      'worker',
      'thread',
      'i/o',
      'single',
      'block'
    ]
  }
]

const SEARCHABLE_KEYWORDS = [
  'react',
  'node',
  'node.js',
  'javascript',
  'sql',
  'remote',
  'hybrid',
  'intern',
  'internship',
  'python',
  'typescript',
  'frontend',
  'backend',
  'full stack'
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

const COPILOT_CARD_STYLE = {
  background: '#FFFFFF',
  borderRadius: 14,
  padding: 12,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  maxWidth: '96%'
}

const WIDGET_OFFSET = {
  position: 'fixed',
  // Safe offset above the injected "Powered by Netlify" badge on mobile & desktop
  bottom: 'calc(96px + env(safe-area-inset-bottom, 0px))',
  right: 16,
  zIndex: 2147483647
}

/* ==========================================================================
   State Persistence & Reply Helpers
   ========================================================================== */

export function loadCopilotState() {
  try {
    const rawState = localStorage.getItem(COPILOT_STORAGE_KEY)
    if (rawState) {
      const parsed = JSON.parse(rawState)
      return {
        ...DEFAULT_COPILOT,
        ...parsed,
        mockInterview: { ...DEFAULT_COPILOT.mockInterview, ...(parsed.mockInterview || {}) }
      }
    }
  } catch {}
  return { ...DEFAULT_COPILOT }
}

export function saveCopilotState(nextState) {
  try {
    localStorage.setItem(COPILOT_STORAGE_KEY, JSON.stringify(nextState))
  } catch {}
  window.dispatchEvent(new CustomEvent('7ca-copilot-sync', { detail: nextState }))
}

function buildBotMessage(type, payload) {
  return {
    id: 'ai-' + Date.now(),
    sender: 'ai',
    type,
    ...payload
  }
}

export function buildCopilotReply(rawText, copilotState, jobs = [], profile = null) {
  const lowerText = rawText.toLowerCase()
  const userSkills = (profile?.skills?.length ? profile.skills : copilotState.skills) || DEFAULT_COPILOT.skills
  const nextMock = { ...copilotState.mockInterview }
  let filterKeywords = copilotState.filterKeywords || []
  let filterLabel = copilotState.filterLabel || ''

  const makeResult = (reply) => ({
    reply,
    nextMock,
    filterKeywords,
    filterLabel
  })

  const isNewCommand =
    lowerText.includes('find ') ||
    lowerText.includes('ats') ||
    lowerText.includes('resume') ||
    lowerText.includes('pitch') ||
    lowerText.includes('cover letter') ||
    lowerText.includes('stop interview') ||
    lowerText.includes('end interview')

  if (lowerText.includes('stop interview') || lowerText.includes('end interview')) {
    nextMock.active = false
    return makeResult(
      buildBotMessage('text', {
        text: 'Mock interview ended! Click **"Start mock interview"** anytime to practice another technical question.'
      })
    )
  }

  if (nextMock.active && !isNewCommand && !lowerText.includes('start mock interview') && !lowerText.includes('next question')) {
    const questionItem = MOCK_QUESTIONS[nextMock.questionIndex % MOCK_QUESTIONS.length]
    const wordCount = rawText.trim().split(/\s+/).length
    const matchedKeywords = questionItem.keywords.filter((keyword) => lowerText.includes(keyword))
    const score = Math.min(
      10,
      Math.max(3, 4 + Math.min(4, matchedKeywords.length) + (wordCount >= 18 ? 2 : wordCount >= 8 ? 1 : 0))
    )
    nextMock.active = false
    nextMock.questionIndex = (nextMock.questionIndex + 1) % MOCK_QUESTIONS.length

    const feedback =
      score >= 8
        ? `Strong technical answer! You covered **${matchedKeywords.slice(0, 3).join(', ') || questionItem.topic + ' fundamentals'}**. Add a concise production edge case for a 10/10.`
        : `Good start (${wordCount} words). Include key terms like **${questionItem.keywords.slice(0, 4).join(', ')}** to strengthen your explanation.`

    return makeResult(
      buildBotMessage('interview_eval', {
        topic: questionItem.topic,
        score,
        feedback
      })
    )
  }

  if (lowerText.includes('mock interview') || lowerText.includes('interview') || lowerText.includes('next question')) {
    const questionItem = MOCK_QUESTIONS[nextMock.questionIndex % MOCK_QUESTIONS.length]
    nextMock.active = true
    return makeResult(
      buildBotMessage('interview_question', {
        topic: questionItem.topic,
        question: questionItem.question
      })
    )
  }

  if (lowerText.includes('ats') || lowerText.includes('resume') || lowerText.includes('skill gap') || lowerText.includes('score')) {
    return makeResult(
      buildBotMessage('ats_audit', {
        score: copilotState.atsScore || 86,
        strongSkills: userSkills.slice(0, 5),
        missingKeywords: (copilotState.missingSkills || DEFAULT_COPILOT.missingSkills).slice(0, 4)
      })
    )
  }

  if (lowerText.includes('pitch') || lowerText.includes('cover letter') || lowerText.includes('message')) {
    const targetJob =
      jobs.find(
        (job) =>
          lowerText.includes((job.title || '').toLowerCase()) ||
          lowerText.includes((job.company || '').toLowerCase())
      ) ||
      jobs[0] || {
        title: 'Frontend Engineer',
        company: 'Northwind Labs',
        pay: '₹6–8 LPA',
        match: 92
      }

    const candidateName = profile?.name || 'Aarav Mehta'
    const pitch = `Hi ${targetJob.company} Hiring Team,\n\nI'm ${candidateName}, a Software Engineer specializing in ${userSkills.slice(0, 3).join(', ')}. I noticed your ${targetJob.title} opening (${targetJob.pay || 'INR Competitive'}) and achieved a ${targetJob.match || 90}% skill match.\n\nI've shipped production React & Node.js applications and would love to contribute to your engineering team!\n\nBest regards,\n${candidateName}`

    return makeResult(
      buildBotMessage('pitch', {
        role: `${targetJob.title} @ ${targetJob.company}`,
        pitch
      })
    )
  }

  const extractedKeywords = SEARCHABLE_KEYWORDS.filter((keyword) => lowerText.includes(keyword))
  if (extractedKeywords.length > 0 || lowerText.includes('job') || lowerText.includes('find') || lowerText.includes('match')) {
    const searchTerms = extractedKeywords.length > 0 ? extractedKeywords : ['react', 'node.js']
    filterKeywords = searchTerms
    filterLabel = searchTerms.map((term) => term.charAt(0).toUpperCase() + term.slice(1)).join(' + ')

    const matchedJobs = jobs.filter((job) =>
      searchTerms.some(
        (keyword) =>
          (job.title || '').toLowerCase().includes(keyword) ||
          (job.company || '').toLowerCase().includes(keyword) ||
          (job.mode || '').toLowerCase().includes(keyword) ||
          (job.type || '').toLowerCase().includes(keyword) ||
          (job.skills || []).some((skill) => skill.toLowerCase().includes(keyword))
      )
    )
    const topJobs = (matchedJobs.length ? matchedJobs : jobs).slice(0, 3)

    return makeResult(
      buildBotMessage('job_cards', {
        summary: `Found **${topJobs.length} top matches** for **${filterLabel}** (synced with Smart Matches):`,
        jobs: topJobs
      })
    )
  }

  return makeResult(
    buildBotMessage('text', {
      text: 'Try asking me to **"Find React & Node.js jobs"**, **"Check my resume ATS score"**, **"Generate recruiter pitch"**, or **"Start mock interview"**!'
    })
  )
}

/* ==========================================================================
   Message Bubble & Chat Thread Components
   ========================================================================== */

function CopilotMessageBubble({ message, apps, copiedId, onCopy, onApplyJob, onAddSkill, onSendPrompt, navigate }) {
  if (message.sender === 'user') {
    return (
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <div
          style={{
            maxWidth: '85%',
            background: '#3B1835',
            color: '#FFFFFF',
            padding: '9px 12px',
            borderRadius: '14px 14px 4px 14px',
            fontSize: 12.5,
            lineHeight: 1.45
          }}
        >
          {message.text}
        </div>
      </div>
    )
  }

  if (message.type === 'job_cards') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: '96%' }}>
        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid #E5E7EB',
            padding: '9px 12px',
            borderRadius: '14px 14px 14px 4px',
            fontSize: 12.5,
            color: '#344054'
          }}
        >
          {message.summary.replace(/\*\*/g, '')}
        </div>
        {(message.jobs || []).map((job) => {
          const isApplied = apps.some((application) => application.jobId === job.id)
          return (
            <div
              key={job.id}
              style={{
                background: '#FFFFFF',
                border: '1px solid #E5E7EB',
                borderRadius: 12,
                padding: 11,
                display: 'flex',
                flexDirection: 'column',
                gap: 8
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 12.5, color: '#101828' }}>{job.title}</div>
                  <div style={{ fontSize: 11.5, color: '#667085' }}>
                    {job.company} · {job.loc || job.location} · {job.pay}
                  </div>
                </div>
                <span className="rc-badge ok" style={{ fontSize: 10.5 }}>
                  {job.matchScore || job.match || 88}% fit
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className={`rc-btn sm ${isApplied ? '' : 'primary'}`}
                  style={{ flex: 1, fontSize: 11.5 }}
                  onClick={() => !isApplied && onApplyJob && onApplyJob(job)}
                >
                  {isApplied ? '✓ Applied' : '1-Click Apply'}
                </button>
                <button
                  type="button"
                  className="rc-btn sm"
                  style={{ fontSize: 11.5 }}
                  onClick={() => navigate(`/jobs?q=${encodeURIComponent(job.title)}`)}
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

  if (message.type === 'ats_audit') {
    return (
      <div style={{ ...COPILOT_CARD_STYLE, border: '1px solid #BAE6FD' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 12.5, color: '#101828' }}>Instant ATS &amp; Skill Gap Audit</strong>
          <span className="rc-badge ok">{message.score}/100</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {(message.strongSkills || []).map((skill) => (
            <span key={skill} className="rc-badge ok" style={{ fontSize: 10.5 }}>
              ✓ {skill}
            </span>
          ))}
        </div>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#B54708' }}>Missing Keywords (click to add):</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {(message.missingKeywords || []).map((keyword) => (
            <button
              key={keyword}
              type="button"
              className="rc-skill-chip"
              style={{ fontSize: 10.5, cursor: 'pointer' }}
              onClick={() => onAddSkill && onAddSkill(keyword)}
            >
              + {keyword}
            </button>
          ))}
        </div>
        <button type="button" className="rc-btn sm primary" onClick={() => navigate('/resume-studio')}>
          Open Resume Studio &amp; ATS
        </button>
      </div>
    )
  }

  if (message.type === 'pitch') {
    return (
      <div style={{ ...COPILOT_CARD_STYLE, border: '1px solid #E9D5E6' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <strong style={{ fontSize: 12, color: '#3B1835' }}>Pitch: {message.role}</strong>
          <button
            type="button"
            className="rc-btn sm primary"
            style={{ fontSize: 11 }}
            onClick={() => onCopy(message.id, message.pitch)}
          >
            {copiedId === message.id ? 'Copied!' : 'Copy'}
          </button>
        </div>
        <div
          style={{
            background: '#F9FAFB',
            border: '1px solid #E5E7EB',
            borderRadius: 10,
            padding: 10,
            fontSize: 11.5,
            color: '#344054',
            whiteSpace: 'pre-line',
            lineHeight: 1.45
          }}
        >
          {message.pitch}
        </div>
      </div>
    )
  }

  if (message.type === 'interview_question') {
    return (
      <div style={{ ...COPILOT_CARD_STYLE, gap: 6, border: '1px solid #BAE6FD' }}>
        <span className="rc-badge info" style={{ alignSelf: 'flex-start', fontSize: 10.5 }}>
          Mock Interview · {message.topic}
        </span>
        <div style={{ fontSize: 12.5, fontWeight: 650, color: '#101828', lineHeight: 1.45 }}>
          {message.question}
        </div>
        <div style={{ fontSize: 11, color: '#667085' }}>Type your answer below for instant /10 scoring.</div>
      </div>
    )
  }

  if (message.type === 'interview_eval') {
    return (
      <div style={{ ...COPILOT_CARD_STYLE, border: '1px solid #A7F3D0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 12.5 }}>Evaluation ({message.topic})</strong>
          <span className="rc-badge ok">{message.score}/10</span>
        </div>
        <div style={{ fontSize: 12, color: '#344054', lineHeight: 1.45 }}>
          {message.feedback.replace(/\*\*/g, '')}
        </div>
        <button type="button" className="rc-btn sm primary" onClick={() => onSendPrompt('Next mock interview question')}>
          Next Question
        </button>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
      <div
        style={{
          maxWidth: '92%',
          background: '#FFFFFF',
          border: '1px solid #E5E7EB',
          padding: '9px 12px',
          borderRadius: '14px 14px 14px 4px',
          fontSize: 12.5,
          color: '#344054',
          lineHeight: 1.45
        }}
      >
        {message.text.replace(/\*\*/g, '')}
      </div>
    </div>
  )
}

export function CopilotThread({ copilotState, onSendPrompt, apps = [], onApplyJob, onAddSkill }) {
  const navigate = useNavigate()
  const [inputValue, setInputValue] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const bottomRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [copilotState.messages.length])

  const handleSubmit = (event) => {
    event.preventDefault()
    if (!inputValue.trim()) return
    onSendPrompt(inputValue.trim())
    setInputValue('')
  }

  const handleCopy = (messageId, text) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {})
    }
    setCopiedId(messageId)
    setTimeout(() => setCopiedId(''), 1800)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: 14,
          background: '#F9FAFB',
          display: 'flex',
          flexDirection: 'column',
          gap: 10
        }}
      >
        {copilotState.messages.map((message) => (
          <CopilotMessageBubble
            key={message.id}
            message={message}
            apps={apps}
            copiedId={copiedId}
            onCopy={handleCopy}
            onApplyJob={onApplyJob}
            onAddSkill={onAddSkill}
            onSendPrompt={onSendPrompt}
            navigate={navigate}
          />
        ))}
        <div ref={bottomRef} />
      </div>

      <div
        style={{
          padding: 10,
          background: '#FFFFFF',
          borderTop: '1px solid #E5E7EB',
          display: 'flex',
          flexDirection: 'column',
          gap: 8
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => onSendPrompt(prompt)}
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
              {prompt}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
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

/* ==========================================================================
   Floating Copilot Widget Shell
   ========================================================================== */

export default function AICopilotWidget({ jobs = [], apps = [], apply, profile }) {
  const navigate = useNavigate()
  const [copilotState, setCopilotState] = useState(loadCopilotState)

  useEffect(() => {
    const handleSync = (event) => {
      if (event.detail) setCopilotState(event.detail)
    }
    window.addEventListener('7ca-copilot-sync', handleSync)
    return () => window.removeEventListener('7ca-copilot-sync', handleSync)
  }, [])

  const updateAndSync = (updater) => {
    setCopilotState((prevState) => {
      const nextState = typeof updater === 'function' ? updater(prevState) : updater
      saveCopilotState(nextState)
      return nextState
    })
  }

  const handleSendPrompt = (promptText) => {
    const userMessage = { id: 'u-' + Date.now(), sender: 'user', type: 'text', text: promptText }
    const stateWithUser = {
      ...copilotState,
      messages: [...copilotState.messages, userMessage]
    }
    const { reply, nextMock, filterKeywords, filterLabel } = buildCopilotReply(
      promptText,
      stateWithUser,
      jobs,
      profile
    )
    updateAndSync({
      ...stateWithUser,
      mockInterview: nextMock,
      filterKeywords,
      filterLabel,
      messages: [...stateWithUser.messages, reply]
    })
  }

  const handleAddSkill = (skill) => {
    updateAndSync((prevState) => ({
      ...prevState,
      skills: prevState.skills.includes(skill) ? prevState.skills : [...prevState.skills, skill],
      missingSkills: prevState.missingSkills.filter((item) => item !== skill),
      atsScore: Math.min(98, (prevState.atsScore || 86) + 3)
    }))
  }

  if (!copilotState.open) {
    return (
      <button
        type="button"
        onClick={() => updateAndSync((prev) => ({ ...prev, open: true }))}
        aria-label="Open 7C AI Assistant"
        style={{
          ...WIDGET_OFFSET,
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
        <span
          style={{
            width: 24,
            height: 24,
            borderRadius: 999,
            background: 'rgba(255,255,255,0.16)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 11
          }}
        >
          7C
        </span>
        <span>7C AI Assistant</span>
      </button>
    )
  }

  return (
    <aside
      aria-label="7C AI Assistant"
      style={{
        ...WIDGET_OFFSET,
        width: 'min(380px, calc(100vw - 32px))',
        height: 'min(500px, calc(100vh - 128px))',
        background: '#FFFFFF',
        border: '1px solid #E5E7EB',
        borderRadius: 18,
        boxShadow: '0 22px 48px rgba(15,23,42,0.22)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}
    >
      <div
        style={{
          background: 'linear-gradient(135deg, #3B1835 0%, #58254F 100%)',
          color: '#FFFFFF',
          padding: '11px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              background: 'rgba(255,255,255,0.16)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 12
            }}
          >
            7C
          </span>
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
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              color: '#FFFFFF',
              borderRadius: 7,
              padding: '4px 8px',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Split View
          </button>
          <button
            type="button"
            onClick={() => updateAndSync((prev) => ({ ...prev, open: false }))}
            aria-label="Minimize 7C AI Assistant"
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              color: '#FFFFFF',
              borderRadius: 7,
              width: 26,
              height: 26,
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer'
            }}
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
