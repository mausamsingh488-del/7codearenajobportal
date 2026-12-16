import { useEffect, useRef, useState } from 'react'
import { getLocalPortalReply, readUploadedFile } from '../utils/assistantLocal.js'
import './ChatWidget.css'

const STORAGE_KEY = '7codearena_chat_history_v1'
const MAX_INPUT_CHARS = 1000
const FALLBACK_ERROR_TEXT = "Sorry, I'm having trouble right now. Please try again."

const QUICK_REPLIES = [
  'Find jobs for me',
  'Improve my resume',
  'Interview tips',
  'How does ATS score work?',
]

function getGreeting(mode) {
  if (mode === 'recruiter') {
    return "Hi! I'm the 7CodeArena Assistant for Recruiters. Ask me for help writing job descriptions, screening candidates, or preparing interview questions."
  }
  return "Hi! I'm the 7CodeArena Assistant. Ask me about finding jobs, improving your resume & ATS score, interview prep, or skill learning."
}

function createGreetingMessage(mode) {
  return {
    id: 'greeting',
    role: 'assistant',
    content: getGreeting(mode),
    isGreeting: true,
  }
}

function loadStoredMessages(mode) {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return [createGreetingMessage(mode)]
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createGreetingMessage(mode)]
    }
    const valid = parsed.filter(
      (m) =>
        m &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    return valid.length > 0 ? valid : [createGreetingMessage(mode)]
  } catch {
    return [createGreetingMessage(mode)]
  }
}

function saveStoredMessages(messages) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages))
  } catch {
    // Ignore sessionStorage errors
  }
}

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

export default function ChatWidget({ mode = 'seeker', portalData = {} }) {
  const [isOpen, setIsOpen] = useState(false)
  const [isHudExpanded, setIsHudExpanded] = useState(false)
  const [messages, setMessages] = useState(() => loadStoredMessages(mode))
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [attachment, setAttachment] = useState(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(false)
  const [clock, setClock] = useState(() => new Date())
  const [activityLog, setActivityLog] = useState(() => [
    { id: 1, time: formatTime(new Date()), text: 'AI Core initialized' },
  ])

  const fabRef = useRef(null)
  const inputRef = useRef(null)
  const fileInputRef = useRef(null)
  const messagesEndRef = useRef(null)
  const recognitionRef = useRef(null)
  const wasOpenRef = useRef(false)

  const pushLog = (text) => {
    setActivityLog((prev) => [{ id: Date.now() + Math.random(), time: formatTime(new Date()), text }, ...prev].slice(0, 20))
  }

  // Sync greeting text with portal mode when no conversation has started
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].isGreeting) {
        const nextGreeting = getGreeting(mode)
        if (prev[0].content !== nextGreeting) {
          return [{ ...prev[0], content: nextGreeting }]
        }
      }
      return prev
    })
    pushLog(`Mode switched to ${mode === 'recruiter' ? 'Recruiter' : 'Job Seeker'}`)
  }, [mode])

  useEffect(() => {
    saveStoredMessages(messages)
  }, [messages])

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isLoading, isOpen, isHudExpanded])

  useEffect(() => {
    if (!isHudExpanded) return undefined
    const timer = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(timer)
  }, [isHudExpanded])

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true
      const timer = setTimeout(() => inputRef.current?.focus(), 40)
      return () => clearTimeout(timer)
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false
      fabRef.current?.focus()
    }
  }, [isOpen, isHudExpanded])

  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setIsOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen])

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop()
        window.speechSynthesis?.cancel()
      } catch {
        // Ignore cleanup errors
      }
    }
  }, [])

  const speakText = (text) => {
    if (!voiceEnabled || typeof window === 'undefined' || !window.speechSynthesis) return
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text.slice(0, 420))
      utter.rate = 1.04
      window.speechSynthesis.speak(utter)
    } catch {
      // Ignore speech synthesis errors
    }
  }

  const handleFileSelect = async (file) => {
    if (!file) return
    try {
      const parsed = await readUploadedFile(file)
      setAttachment(parsed)
      pushLog(`Attached: ${parsed.name} (${parsed.sizeKb} KB)`)
    } catch {
      pushLog('Failed to read selected file')
    }
  }

  const toggleMicrophone = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop()
      } catch {
        // Ignore stop errors
      }
      setIsListening(false)
      pushLog('Microphone paused')
      return
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRec) {
      pushLog('Voice input not supported in this browser')
      setMessages((prev) => [
        ...prev,
        {
          id: `info-${Date.now()}`,
          role: 'assistant',
          content: 'Voice recognition is not supported in this browser. You can type your question or use Chrome/Edge.',
        },
      ])
      return
    }

    try {
      const rec = new SpeechRec()
      rec.lang = 'en-IN'
      rec.interimResults = false
      rec.maxAlternatives = 1

      rec.onstart = () => {
        setIsListening(true)
        pushLog('Microphone listening...')
      }
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || ''
        if (transcript.trim()) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript).slice(0, MAX_INPUT_CHARS))
          pushLog(`Voice captured (${transcript.trim().slice(0, 28)}...)`)
        }
      }
      rec.onerror = () => {
        setIsListening(false)
        pushLog('Microphone input unavailable')
      }
      rec.onend = () => {
        setIsListening(false)
      }

      recognitionRef.current = rec
      rec.start()
    } catch {
      setIsListening(false)
      pushLog('Could not start microphone')
    }
  }

  const sendMessage = async (rawText) => {
    const cleanUserText = (rawText ?? input).trim()
    if (!cleanUserText || isLoading) return

    const displayText = attachment
      ? `${cleanUserText}\n[Attached: ${attachment.name} (${attachment.sizeKb} KB)]`
      : cleanUserText

    const payloadContent =
      attachment?.readable && attachment.excerpt
        ? `${cleanUserText}\n\n[File ${attachment.name}: ${attachment.excerpt}]`.slice(0, MAX_INPUT_CHARS)
        : cleanUserText.slice(0, MAX_INPUT_CHARS)

    const userMsg = {
      id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      role: 'user',
      content: displayText,
      apiContent: payloadContent,
    }

    const nextMessages = [...messages, userMsg]
    setMessages(nextMessages)
    if (rawText === undefined) setInput('')
    const currentAttachment = attachment
    setAttachment(null)
    setIsLoading(true)
    pushLog(`Prompt sent (${mode})`)

    const apiHistory = nextMessages
      .filter((m) => !m.isGreeting && !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, content: (m.apiContent || m.content).slice(0, MAX_INPUT_CHARS) }))

    try {
      const res = await fetch('/.netlify/functions/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: apiHistory, mode }),
      })

      const contentType = res.headers.get('content-type') || ''

      // Under plain `vite` local dev without `netlify dev`, /.netlify/functions/* falls back to HTML/404.
      if (res.status === 404 || !contentType.includes('application/json')) {
        const localReply = await getLocalPortalReply({
          text: cleanUserText,
          mode,
          portalData,
          attachment: currentAttachment,
        })
        setMessages((prev) => [
          ...prev,
          { id: `bot-${Date.now()}`, role: 'assistant', content: localReply },
        ])
        pushLog('Replied via local portal engine')
        speakText(localReply)
        return
      }

      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data?.reply) {
        throw new Error(data?.error || 'Request failed')
      }

      setMessages((prev) => [
        ...prev,
        { id: `bot-${Date.now()}`, role: 'assistant', content: data.reply },
      ])
      pushLog('AI response delivered')
      speakText(data.reply)
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: FALLBACK_ERROR_TEXT,
          isError: true,
        },
      ])
      pushLog('Assistant request failed')
    } finally {
      setIsLoading(false)
    }
  }

  const handleClear = () => {
    const fresh = [createGreetingMessage(mode)]
    setMessages(fresh)
    setAttachment(null)
    try {
      window.sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      // Ignore sessionStorage errors
    }
    pushLog('Conversation cleared')
    inputRef.current?.focus()
  }

  const handleFormSubmit = (e) => {
    e.preventDefault()
    sendMessage()
  }

  const handleTextareaKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const jobsCount = Array.isArray(portalData.jobs) ? portalData.jobs.length : 0
  const appsCount = Array.isArray(portalData.apps) ? portalData.apps.length : 0
  const savedCount = Array.isArray(portalData.saved) ? portalData.saved.length : 0
  const candCount = Array.isArray(portalData.candidates) ? portalData.candidates.length : 0
  const shortlistedCount = Array.isArray(portalData.candidates)
    ? portalData.candidates.filter((c) => c.status === 'Shortlisted' || c.status === 'Interview').length
    : 0

  const coreStateLabel = isListening ? 'LISTENING' : isLoading ? 'PROCESSING' : 'STANDBY'

  const renderMessageList = (className) => (
    <div className={className} role="log" aria-live="polite" aria-label="Chat history">
      {messages.map((msg) => (
        <div key={msg.id} className={`ca-chat-row ${msg.role}${msg.isError ? ' is-error' : ''}`}>
          <div className="ca-chat-bubble">{msg.content}</div>
        </div>
      ))}

      {isLoading && (
        <div className="ca-chat-row assistant">
          <div className="ca-chat-typing" role="status" aria-label="Assistant is typing">
            <span className="ca-chat-dot" />
            <span className="ca-chat-dot" />
            <span className="ca-chat-dot" />
          </div>
        </div>
      )}
      <div ref={messagesEndRef} />
    </div>
  )

  const renderQuickChips = (className) => (
    <div className={className} aria-label="Quick prompts">
      {QUICK_REPLIES.map((prompt) => (
        <button
          key={prompt}
          type="button"
          className="ca-chat-chip"
          onClick={() => sendMessage(prompt)}
          disabled={isLoading}
        >
          {prompt}
        </button>
      ))}
    </div>
  )

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.pdf,.doc,.docx,.json,.csv,.js,.jsx,.ts,.py"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) handleFileSelect(file)
          e.target.value = ''
        }}
      />

      {!isOpen && (
        <button
          ref={fabRef}
          type="button"
          className="ca-chat-fab"
          onClick={() => setIsOpen(true)}
          aria-label="Open 7CodeArena Assistant"
          aria-expanded={false}
          aria-controls="ca-chat-panel"
          title="7CodeArena AI Assistant"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" strokeDasharray="4 2" />
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
          </svg>
        </button>
      )}

      {/* COMPACT RIGHT-DOCKED CHATBOT PANEL */}
      {isOpen && !isHudExpanded && (
        <section
          id="ca-chat-panel"
          className="ca-chat-panel"
          role="dialog"
          aria-label="7CodeArena Assistant"
        >
          <header className="ca-chat-header">
            <div className="ca-chat-title-wrap">
              <div className={`ca-mini-orb${isLoading || isListening ? ' is-busy' : ''}`} aria-hidden="true">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                </svg>
              </div>
              <div style={{ minWidth: 0 }}>
                <h2 className="ca-chat-title">7CodeArena Assistant</h2>
                <p className="ca-chat-subtitle">
                  {mode === 'recruiter' ? 'Recruiter AI Copilot' : 'Career AI Guide'} · {coreStateLabel}
                </p>
              </div>
            </div>

            <div className="ca-chat-actions">
              <button
                type="button"
                className="ca-chat-icon-btn"
                onClick={() => setIsHudExpanded(true)}
                aria-label="Open Command HUD View"
                title="Expand into Command HUD"
              >
                HUD
              </button>
              <button
                type="button"
                className={`ca-chat-icon-btn square${voiceEnabled ? ' is-active' : ''}`}
                onClick={() => setVoiceEnabled((v) => !v)}
                aria-label={voiceEnabled ? 'Mute voice replies' : 'Enable voice replies'}
                title={voiceEnabled ? 'Voice replies ON' : 'Voice replies OFF'}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  {voiceEnabled ? <path d="M15.54 8.46a5 5 0 0 1 0 7.07" /> : <line x1="22" y1="9" x2="16" y2="15" />}
                </svg>
              </button>
              <button
                type="button"
                className="ca-chat-icon-btn"
                onClick={handleClear}
                aria-label="Clear chat"
                title="Clear chat"
              >
                Clear
              </button>
              <button
                type="button"
                className="ca-chat-icon-btn square"
                onClick={() => setIsOpen(false)}
                aria-label="Close chat"
                title="Close (Esc)"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
          </header>

          {renderMessageList('ca-chat-messages')}

          {attachment && (
            <div className="ca-chat-attachment-bar">
              <span>Attached: {attachment.name} ({attachment.sizeKb} KB)</span>
              <button
                type="button"
                className="ca-chat-attachment-remove"
                onClick={() => setAttachment(null)}
                aria-label="Remove attached file"
              >
                ×
              </button>
            </div>
          )}

          {renderQuickChips('ca-chat-chips')}

          <form className="ca-chat-form" onSubmit={handleFormSubmit}>
            <button
              type="button"
              className="ca-chat-tool-btn"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach resume or file"
              title="Attach resume or file"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
              </svg>
            </button>

            <button
              type="button"
              className={`ca-chat-tool-btn${isListening ? ' is-listening' : ''}`}
              onClick={toggleMicrophone}
              aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
              title={isListening ? 'Listening... Click to stop' : 'Speak a question'}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
              </svg>
            </button>

            <div className="ca-chat-input-wrap">
              <textarea
                ref={inputRef}
                className="ca-chat-input"
                rows={1}
                maxLength={MAX_INPUT_CHARS}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="Ask 7CodeArena Assistant..."
                aria-label="Message input"
              />
              {input.length > 800 && (
                <span className="ca-chat-counter">
                  {input.length}/{MAX_INPUT_CHARS}
                </span>
              )}
            </div>

            <button
              type="submit"
              className="ca-chat-send"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
              title="Send"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </form>
        </section>
      )}

      {/* EXPANDED J.A.R.V.I.S-INSPIRED HUD COMMAND CENTER IN 7CODEARENA THEME */}
      {isOpen && isHudExpanded && (
        <div
          className="ca-hud-backdrop"
          role="dialog"
          aria-label="7CodeArena Assistant Command HUD"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsHudExpanded(false)
          }}
        >
          <section id="ca-chat-panel" className="ca-hud-shell">
            <header className="ca-hud-topbar">
              <div className="ca-hud-top-left">
                <span>7CA · AI CORE</span>
                <span className="ca-hud-mode-tag">
                  {mode === 'recruiter' ? 'RECRUITER' : 'JOB SEEKER'}
                </span>
              </div>

              <div className="ca-hud-brand">7CODEARENA</div>

              <div className="ca-hud-top-right">
                <div className="ca-hud-clock">
                  <div className="ca-hud-clock-time">{formatTime(clock)}</div>
                  <div className="ca-hud-clock-date">
                    {clock.toLocaleDateString(undefined, { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                </div>
                <button type="button" className="ca-hud-btn" onClick={handleClear} aria-label="Clear chat">
                  Clear
                </button>
                <button type="button" className="ca-hud-btn" onClick={() => setIsHudExpanded(false)} aria-label="Minimize to compact chat">
                  Compact
                </button>
                <button type="button" className="ca-hud-btn" onClick={() => setIsOpen(false)} aria-label="Close assistant">
                  Close
                </button>
              </div>
            </header>

            <div className="ca-hud-grid">
              {/* LEFT MONITOR COLUMN */}
              <aside className="ca-hud-col left-col" aria-label="Portal telemetry">
                <div className="ca-hud-card">
                  <div className="ca-hud-card-label">
                    <span>▸ Portal Monitor</span>
                    <span>LIVE</span>
                  </div>

                  <div className="ca-hud-metric">
                    <div className="ca-hud-metric-head">
                      <span>OPEN JOBS</span>
                      <span>{jobsCount}</span>
                    </div>
                    <div className="ca-hud-bar-track">
                      <div className="ca-hud-bar-fill" style={{ width: `${Math.min(100, Math.max(12, jobsCount * 5))}%` }} />
                    </div>
                  </div>

                  {mode === 'recruiter' ? (
                    <>
                      <div className="ca-hud-metric">
                        <div className="ca-hud-metric-head">
                          <span>CANDIDATES</span>
                          <span>{candCount}</span>
                        </div>
                        <div className="ca-hud-bar-track">
                          <div className="ca-hud-bar-fill" style={{ width: `${Math.min(100, Math.max(12, candCount * 6))}%` }} />
                        </div>
                      </div>
                      <div className="ca-hud-metric">
                        <div className="ca-hud-metric-head">
                          <span>SHORTLISTED</span>
                          <span>{shortlistedCount}</span>
                        </div>
                        <div className="ca-hud-bar-track">
                          <div className="ca-hud-bar-fill" style={{ width: `${Math.min(100, Math.max(10, shortlistedCount * 12))}%` }} />
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="ca-hud-metric">
                        <div className="ca-hud-metric-head">
                          <span>SAVED JOBS</span>
                          <span>{savedCount}</span>
                        </div>
                        <div className="ca-hud-bar-track">
                          <div className="ca-hud-bar-fill" style={{ width: `${Math.min(100, Math.max(10, savedCount * 14))}%` }} />
                        </div>
                      </div>
                      <div className="ca-hud-metric">
                        <div className="ca-hud-metric-head">
                          <span>APPLICATIONS</span>
                          <span>{appsCount}</span>
                        </div>
                        <div className="ca-hud-bar-track">
                          <div className="ca-hud-bar-fill" style={{ width: `${Math.min(100, Math.max(10, appsCount * 14))}%` }} />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                <div className="ca-hud-status-stack">
                  <div className="ca-hud-status-pill ok">● AI CORE ACTIVE</div>
                  <div className="ca-hud-status-pill">PORTAL SYNCED</div>
                  <div className="ca-hud-status-pill">
                    {mode === 'recruiter' ? 'HIRING PROTOCOL' : 'CAREER PROTOCOL'}
                  </div>
                </div>
              </aside>

              {/* CENTER REACTOR + CONVERSATION */}
              <main className="ca-hud-center">
                <div className={`ca-hud-reactor-bar${isLoading || isListening ? ' is-busy' : ''}`}>
                  <div className={`ca-hud-reactor${isLoading || isListening ? ' is-busy' : ''}`} aria-hidden="true">
                    <span className="ca-hud-ring-outer" />
                    <span className="ca-hud-ring-mid" />
                    <span className="ca-hud-ring-core">7CA</span>
                  </div>

                  <div className="ca-hud-reactor-meta">
                    <div className="ca-hud-state-line">● {coreStateLabel}</div>
                    <div className="ca-hud-state-sub">
                      {mode === 'recruiter'
                        ? 'Ready to draft JDs, evaluate candidates, and suggest interview rounds.'
                        : 'Ready to help with job search, ATS resume reviews, and interview prep.'}
                    </div>
                    <div className="ca-hud-eq" aria-hidden="true">
                      <span /><span /><span /><span /><span /><span /><span /><span /><span /><span />
                    </div>
                  </div>
                </div>

                {renderMessageList('ca-hud-messages')}
                {renderQuickChips('ca-hud-chips')}
              </main>

              {/* RIGHT CONTROLS: ACTIVITY LOG, FILE UPLOAD, COMMAND INPUT & MIC */}
              <aside className="ca-hud-col">
                <div className="ca-hud-card" style={{ flex: 1, minHeight: 0 }}>
                  <div className="ca-hud-card-label">
                    <span>▸ Activity Log</span>
                    <span>{messages.length} MSG</span>
                  </div>
                  <div className="ca-hud-log-list">
                    {activityLog.map((entry) => (
                      <div key={entry.id} className="ca-hud-log-item">
                        <span className="ca-hud-log-time">[{entry.time}]</span>
                        <span>{entry.text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ca-hud-card">
                  <div className="ca-hud-card-label">
                    <span>▸ File Upload</span>
                    {attachment && (
                      <button
                        type="button"
                        onClick={() => setAttachment(null)}
                        style={{ background: 'none', border: 0, color: '#BFE9FF', cursor: 'pointer', fontSize: 11 }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <div
                    role="button"
                    tabIndex={0}
                    className={`ca-hud-upload${isDragOver ? ' is-drag' : ''}`}
                    onClick={() => fileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        fileInputRef.current?.click()
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setIsDragOver(true)
                    }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setIsDragOver(false)
                      const file = e.dataTransfer.files?.[0]
                      if (file) handleFileSelect(file)
                    }}
                    aria-label="Drop resume or file here or click to browse"
                  >
                    <div className="ca-hud-upload-title">
                      {attachment ? `${attachment.name} (${attachment.sizeKb} KB)` : 'Drop file here or Click to Browse'}
                    </div>
                    <div className="ca-hud-upload-sub">Resume · JD · TXT · MD · Code · PDF</div>
                  </div>
                </div>

                <div className="ca-hud-card">
                  <div className="ca-hud-card-label">
                    <span>▸ Command Input</span>
                    <span>{input.length}/{MAX_INPUT_CHARS}</span>
                  </div>
                  <form className="ca-hud-cmd-form" onSubmit={handleFormSubmit}>
                    <textarea
                      ref={inputRef}
                      className="ca-chat-input"
                      rows={2}
                      maxLength={MAX_INPUT_CHARS}
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      onKeyDown={handleTextareaKeyDown}
                      placeholder="Type a command or question..."
                      aria-label="Command input"
                    />
                    <button
                      type="submit"
                      className="ca-chat-send"
                      disabled={!input.trim() || isLoading}
                      aria-label="Send command"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                        <polygon points="5 3 19 12 5 21 5 3" />
                      </svg>
                    </button>
                  </form>

                  <button
                    type="button"
                    className={`ca-hud-mic-btn${isListening ? ' is-active' : ''}`}
                    onClick={toggleMicrophone}
                    aria-label={isListening ? 'Disable microphone' : 'Activate microphone'}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                    </svg>
                    <span>{isListening ? 'MICROPHONE ACTIVE' : 'ACTIVATE MICROPHONE'}</span>
                  </button>

                  <button
                    type="button"
                    className="ca-hud-btn"
                    onClick={() => setVoiceEnabled((v) => !v)}
                    style={{ width: '100%' }}
                  >
                    {voiceEnabled ? 'VOICE READOUT: ON' : 'VOICE READOUT: OFF'}
                  </button>
                </div>
              </aside>
            </div>

            <footer className="ca-hud-footer">
              <span>[ESC] Close · [Enter] Send · [Shift+Enter] New Line</span>
              <span>7CodeArena AI Assistant · Plum &amp; Ice-Cyan Theme</span>
            </footer>
          </section>
        </div>
      )}
    </>
  )
}
