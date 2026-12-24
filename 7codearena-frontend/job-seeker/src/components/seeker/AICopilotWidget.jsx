import { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { FEATURE_FLAGS } from '../../config/featureFlags.js'
import { BrandMark } from '../BrandMark.jsx'

/* ==========================================================================
   Constants & Mock Interview Bank
   ========================================================================== */

export const COPILOT_STORAGE_KEY = '7ca_copilot_state_v1'

export const QUICK_PROMPTS = [
  'Find React & Node.js jobs',
  ...(FEATURE_FLAGS.SHOW_RESUME_STUDIO ? ['Check my resume ATS score'] : []),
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

function resolveAssistantProfileName(profile = null) {
  const raw = String(profile?.name || '').trim()
  if (raw && !['user', 'candidate'].includes(raw.toLowerCase())) return raw
  const emailPart = String(profile?.email || '').split('@')[0].trim()
  return emailPart || ''
}

export function buildCopilotGreeting(profile = null) {
  const name = resolveAssistantProfileName(profile)
  const prefix = name ? `Hi ${name}!` : 'Welcome!'
  const capabilities = FEATURE_FLAGS.SHOW_RESUME_STUDIO
    ? 'job matches, data-driven ATS checks, recruiter pitches, or mock interviews'
    : 'job matches, recruiter pitches, or mock interviews'
  return `${prefix} I am the **7CodeArena Rule-Based Assistant** (deterministic matching, no external LLM). Try a quick prompt below for ${capabilities}.`
}

export function computeRuleBasedAtsFromProfile(profile = null, jobs = [], resumesCount = 0) {
  const skills = Array.isArray(profile?.skills) ? profile.skills.filter(Boolean) : []
  const hasProjects = Array.isArray(profile?.projects) && profile.projects.length > 0
  const hasContact = Boolean(profile?.name && profile?.email && profile?.headline)
  const hasData = resumesCount > 0 || skills.length > 0 || hasProjects

  if (!hasData) {
    return {
      hasResumeData: false,
      score: null,
      strongSkills: [],
      missingKeywords: [],
      explanation: 'No resume or profile skills found yet. Add skills/projects in My Profile or upload a resume to calculate your rule-based ATS score.'
    }
  }

  let score = 0
  const parts = []
  if (resumesCount > 0) { score += 35; parts.push(`${resumesCount} resume uploaded`) }
  if (hasContact) { score += 15; parts.push('contact & headline complete') }
  if (skills.length >= 4) { score += 20; parts.push(`${skills.length} skills listed`) }
  else if (skills.length > 0) { score += 10; parts.push(`${skills.length} skill(s) listed`) }
  if (hasProjects) { score += 15; parts.push('projects added') }
  if (profile?.links?.github || profile?.links?.portfolio || profile?.links?.linkedin) { score += 15; parts.push('portfolio links present') }

  const lowerSkills = skills.map((s) => s.toLowerCase())
  const freq = new Map()
  ;(jobs || []).forEach((job) => {
    ;(job.skills || []).forEach((sk) => {
      const low = String(sk).toLowerCase()
      if (!lowerSkills.some((u) => u === low || u.includes(low) || low.includes(u))) {
        freq.set(sk, (freq.get(sk) || 0) + 1)
      }
    })
  })
  const missingKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([skill]) => skill)

  return {
    hasResumeData: true,
    score: Math.min(100, score),
    strongSkills: skills.slice(0, 6),
    missingKeywords,
    explanation: `Rule-based ATS score computed from your real profile data (${parts.join(', ')}).`
  }
}

const DEFAULT_COPILOT = {
  open: false,
  filterKeywords: [],
  filterLabel: '',
  mockInterview: { active: false, questionIndex: 0 },
  skills: [],
  missingSkills: [],
  atsScore: null,
  messages: [
    {
      id: 'welcome-1',
      sender: 'ai',
      type: 'text',
      text: buildCopilotGreeting(null)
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
  // Safe offset above the injected "Powered by Netlify" badge on mobile & desktop, below modals/popovers
  bottom: 'calc(96px + env(safe-area-inset-bottom, 0px))',
  right: 16,
  zIndex: 45
}

/* ==========================================================================
   State Persistence & Reply Helpers
   ========================================================================== */

export function loadCopilotState(profile = null) {
  try {
    const rawState = localStorage.getItem(COPILOT_STORAGE_KEY)
    if (rawState) {
      const parsed = JSON.parse(rawState)
      const sanitizedMessages = (Array.isArray(parsed.messages) ? parsed.messages : DEFAULT_COPILOT.messages).map((m) =>
        m.id === 'welcome-1'
          ? { ...m, text: buildCopilotGreeting(profile) }
          : m
      )
      return {
        ...DEFAULT_COPILOT,
        ...parsed,
        messages: sanitizedMessages,
        mockInterview: { ...DEFAULT_COPILOT.mockInterview, ...(parsed.mockInterview || {}) }
      }
    }
  } catch {}
  return {
    ...DEFAULT_COPILOT,
    messages: [{ id: 'welcome-1', sender: 'ai', type: 'text', text: buildCopilotGreeting(profile) }]
  }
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

export function buildCopilotReply(rawText, copilotState, jobs = [], profile = null, resumesCount = 0) {
  const lowerText = rawText.toLowerCase()
  const userSkills = [
    ...new Set([
      ...(Array.isArray(profile?.skills) ? profile.skills : []),
      ...(Array.isArray(copilotState.skills) ? copilotState.skills : [])
    ].filter(Boolean))
  ]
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
    const atsAudit = computeRuleBasedAtsFromProfile(
      { ...(profile || {}), skills: userSkills },
      jobs,
      resumesCount
    )
    return makeResult(
      buildBotMessage('ats_audit', {
        score: atsAudit.score,
        hasResumeData: atsAudit.hasResumeData,
        explanation: atsAudit.explanation,
        strongSkills: atsAudit.strongSkills,
        missingKeywords: atsAudit.missingKeywords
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
        title: 'Software Engineer',
        company: 'Hiring Team',
        pay: 'Competitive',
        match: null
      }

    const candidateName = resolveAssistantProfileName(profile) || 'Applicant'
    const skillsText = userSkills.length ? userSkills.slice(0, 3).join(', ') : 'software engineering'
    const matchPhrase = targetJob.matchScore || targetJob.match ? ` (${targetJob.matchScore || targetJob.match}% skill match)` : ''
    const pitch = `Hi ${targetJob.company} Hiring Team,\n\nI'm ${candidateName}, a Software Engineer specializing in ${skillsText}. I noticed your ${targetJob.title} opening (${targetJob.pay || 'Competitive'})${matchPhrase} and would love to contribute to your engineering team.\n\nBest regards,\n${candidateName}`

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
      text: FEATURE_FLAGS.SHOW_RESUME_STUDIO
        ? 'Try asking me to **"Find React & Node.js jobs"**, **"Check my resume ATS score"**, **"Generate recruiter pitch"**, or **"Start mock interview"**!'
        : 'Try asking me to **"Find React & Node.js jobs"**, **"Generate recruiter pitch"**, or **"Start mock interview"**!'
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <strong style={{ fontSize: 12.5, color: '#101828' }}>Rule-Based ATS &amp; Skill Gap Audit</strong>
          {message.score !== null && message.score !== undefined ? (
            <span className="rc-badge ok">{message.score}/100</span>
          ) : (
            <span className="rc-badge warn">No Data</span>
          )}
        </div>
        {message.explanation && (
          <div style={{ fontSize: 11.5, color: '#475467', lineHeight: 1.4 }}>{message.explanation}</div>
        )}
        {(message.strongSkills || []).length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {message.strongSkills.map((skill) => (
              <span key={skill} className="rc-badge ok" style={{ fontSize: 10.5 }}>
                ✓ {skill}
              </span>
            ))}
          </div>
        )}
        {(message.missingKeywords || []).length > 0 && (
          <>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#B54708' }}>Missing Keywords (click to add):</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {message.missingKeywords.map((keyword) => (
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
          </>
        )}
        {FEATURE_FLAGS.SHOW_RESUME_STUDIO ? (
          <button type="button" className="rc-btn sm primary" onClick={() => navigate('/resume-studio')}>
            Open Resume Studio &amp; ATS
          </button>
        ) : (
          <button type="button" className="rc-btn sm primary" onClick={() => navigate('/profile')}>
            Open My Profile
          </button>
        )}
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
          overscrollBehavior: 'contain',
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

export default function AICopilotWidget({ jobs = [], apps = [], apply, profile, resumesCount = 0 }) {
  const navigate = useNavigate()
  const location = useLocation()
  const fabRef = useRef(null)
  const panelRef = useRef(null)
  const closeBtnRef = useRef(null)
  const prevOpenRef = useRef(false)
  const [copilotState, setCopilotState] = useState(() => loadCopilotState(profile))
  const [hasBlockingOverlay, setHasBlockingOverlay] = useState(() =>
    typeof document !== 'undefined' && document.body ? document.body.classList.contains('rc-scroll-locked') : false
  )

  useEffect(() => {
    setCopilotState((prev) => ({
      ...prev,
      messages: prev.messages.map((m) => (m.id === 'welcome-1' ? { ...m, text: buildCopilotGreeting(profile) } : m))
    }))
  }, [profile?.name, profile?.email])

  useEffect(() => {
    const handleSync = (event) => {
      if (event.detail) setCopilotState(event.detail)
    }
    window.addEventListener('7ca-copilot-sync', handleSync)
    return () => window.removeEventListener('7ca-copilot-sync', handleSync)
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined' || !document.body || typeof MutationObserver === 'undefined') return undefined
    const checkOverlay = () => {
      setHasBlockingOverlay(document.body.classList.contains('rc-scroll-locked'))
    }
    checkOverlay()
    const observer = new MutationObserver(checkOverlay)
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])

  const updateAndSync = (updater) => {
    setCopilotState((prevState) => {
      const nextState = typeof updater === 'function' ? updater(prevState) : updater
      saveCopilotState(nextState)
      return nextState
    })
  }

  useEffect(() => {
    if (!copilotState.open) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        updateAndSync((prev) => ({ ...prev, open: false }))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [copilotState.open])

  useEffect(() => {
    const wasOpen = prevOpenRef.current
    prevOpenRef.current = copilotState.open
    if (!wasOpen && copilotState.open) {
      const target = closeBtnRef.current || panelRef.current
      if (target && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => target.focus())
      } else {
        target?.focus()
      }
    } else if (wasOpen && !copilotState.open) {
      fabRef.current?.focus()
    }
  }, [copilotState.open])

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
      profile,
      resumesCount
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
      missingSkills: prevState.missingSkills.filter((item) => item !== skill)
    }))
  }

  const currentPath = (location?.pathname || '').toLowerCase()
  const isPostJobForm = currentPath.includes('/post-job')
  const isMobileDetailSheet = new URLSearchParams(location?.search || '').get('detail') === '1'
  const shouldHideWidget = isPostJobForm || isMobileDetailSheet || hasBlockingOverlay

  if (shouldHideWidget) {
    return null
  }

  if (!copilotState.open) {
    return (
      <button
        ref={fabRef}
        type="button"
        className="ai-fab-btn"
        onClick={() => updateAndSync((prev) => ({ ...prev, open: true }))}
        aria-label="Open AI assistant"
        aria-expanded={false}
        data-hover-label="AI Assistant"
        title="AI Assistant"
      >
        <BrandMark size={28} frameless alt="" />
      </button>
    )
  }

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      role="dialog"
      aria-label="AI Assistant"
      className="ai-panel-drawer"
    >
      <div
        style={{
          background: 'linear-gradient(135deg, #3B1835 0%, #58254F 100%)',
          color: '#FFFFFF',
          padding: '11px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexShrink: 0
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
          <BrandMark size={30} frameless alt="" />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 750 }}>7CodeArena AI Assistant</div>
            <div style={{ fontSize: 10.5, opacity: 0.82 }}>Rule-based Assistant · No external LLM</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            onClick={() => navigate('/smart-matches')}
            title="Open Split-View"
            style={{
              background: 'rgba(255,255,255,0.14)',
              border: 'none',
              color: '#FFFFFF',
              borderRadius: 7,
              padding: '5px 9px',
              fontSize: 11,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            Split View
          </button>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={() => updateAndSync((prev) => ({ ...prev, open: false }))}
            aria-label="Close AI assistant"
            title="Close (Esc)"
            style={{
              background: 'rgba(255,255,255,0.18)',
              border: '1px solid rgba(255,255,255,0.22)',
              color: '#FFFFFF',
              borderRadius: 7,
              width: 30,
              height: 30,
              fontSize: 14,
              fontWeight: 700,
              lineHeight: 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            ✕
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
