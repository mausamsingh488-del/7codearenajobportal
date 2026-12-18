import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../utils/api.js'
import { RIcon } from './RecruiterIcons.jsx'

const EXAMPLE_PROMPTS = [
  'Find 10 React developers with 0–1 years of experience',
  'Identify the strongest candidates for my current jobs',
  "Summarize today's applications",
  'Find applications waiting for review',
  'Generate a job description',
  'Suggest interview questions'
]

export default function AiHiringAssistant({ basePath = '/recruiter', onSelectCandidate }) {
  const navigate = useNavigate()
  const [prompt, setPrompt] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      title: '7CodeArena Intelligence Ready',
      summary: 'Ask me to rank candidates from your database, summarize pending reviews, draft role-specific job descriptions, or prepare interview rounds.',
      recommendations: []
    }
  ])

  const runPrompt = async (queryText) => {
    const clean = (queryText || prompt).trim()
    if (!clean || loading) return
    setPrompt('')
    setMessages(prev => [...prev, { role: 'user', text: clean }])
    setLoading(true)

    try {
      const res = await api.askHiringAssistant(clean)
      setMessages(prev => [...prev, { role: 'assistant', ...res }])
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          title: 'Assistant Unavailable',
          summary: err.message || 'Could not reach hiring assistant API. Verify backend server is running.'
        }
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="rc-ai-card" aria-label="AI Hiring Assistant">
      <div className="rc-card-head">
        <div className="rc-card-title-wrap">
          <span className="rc-ai-badge">
            <RIcon name="sparkles" size={13} /> AI Copilot
          </span>
          <h2 className="rc-card-title">AI Hiring Assistant</h2>
        </div>
        <span className="rc-badge info">Grounded in Live DB</span>
      </div>

      <div className="rc-ai-prompts" aria-label="Suggested Prompts">
        {EXAMPLE_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="rc-prompt-chip"
            onClick={() => runPrompt(q)}
            disabled={loading}
          >
            {q}
          </button>
        ))}
      </div>

      <div className="rc-ai-chat-log" role="log" aria-live="polite">
        {messages.map((m, idx) => (
          <div key={idx} className={`rc-ai-msg ${m.role}`}>
            {m.role === 'user' ? (
              <span>{m.text}</span>
            ) : (
              <div>
                {m.title && <div style={{ fontWeight: 750, color: '#3A0F34', marginBottom: 4 }}>{m.title}</div>}
                <div style={{ color: '#344054' }}>{m.summary}</div>

                {Array.isArray(m.bullets) && m.bullets.length > 0 && (
                  <ul style={{ margin: '8px 0 0', paddingLeft: 18, color: '#344054', fontSize: 12.5 }}>
                    {m.bullets.map((b, bi) => <li key={bi}>{b}</li>)}
                  </ul>
                )}

                {m.jd && (
                  <div style={{ marginTop: 10, padding: 10, borderRadius: 8, background: '#F6F8FA', border: '1px solid #DDE3E8', fontSize: 12.5 }}>
                    <div style={{ fontWeight: 700 }}>{m.jd.role} · {m.jd.company} ({m.jd.mode})</div>
                    <p style={{ margin: '4px 0 6px', color: '#475467' }}>{m.jd.overview}</p>
                    <div style={{ fontWeight: 650, marginTop: 4 }}>Key Responsibilities:</div>
                    <ul style={{ margin: '3px 0 6px', paddingLeft: 16 }}>
                      {m.jd.responsibilities.map((r, ri) => <li key={ri}>{r}</li>)}
                    </ul>
                    <button
                      type="button"
                      className="rc-btn sm primary"
                      onClick={() => navigate(`${basePath}/post-job`)}
                    >
                      Use in Job Composer
                    </button>
                  </div>
                )}

                {Array.isArray(m.questions) && m.questions.length > 0 && (
                  <div className="rc-ai-rec-list">
                    {m.questions.map((qItem, qi) => (
                      <div key={qi} className="rc-ai-rec-item" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 3 }}>
                        <span className="rc-badge primary">{qItem.topic}</span>
                        <div style={{ fontWeight: 600, fontSize: 12.5 }}>{qItem.question}</div>
                        <span style={{ fontSize: 11, color: '#667085' }}>Evaluates: {qItem.evaluates}</span>
                      </div>
                    ))}
                  </div>
                )}

                {Array.isArray(m.recommendations) && m.recommendations.length > 0 && (
                  <div className="rc-ai-rec-list">
                    {m.recommendations.map((rec) => (
                      <div key={rec.id} className="rc-ai-rec-item">
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>
                            {rec.name} <span style={{ fontWeight: 500, color: '#667085' }}>· {rec.role}</span>
                          </div>
                          <div style={{ fontSize: 11.5, color: '#475467', marginTop: 2 }}>{rec.reason}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                          {rec.ai != null && <span className="rc-badge ok">AI {rec.ai}%</span>}
                          <button
                            type="button"
                            className="rc-btn sm"
                            onClick={() => {
                              if (onSelectCandidate) onSelectCandidate(rec.id)
                              else navigate(`${basePath}/applicants?candidate=${rec.id}`)
                            }}
                          >
                            Inspect
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="rc-ai-msg assistant" style={{ color: '#667085' }}>
            Analyzing authorized candidate & job records...
          </div>
        )}
      </div>

      <form
        className="rc-ai-input-row"
        onSubmit={(e) => {
          e.preventDefault()
          runPrompt()
        }}
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask AI about candidates, skill matches, today's applicants, or JD drafts..."
          aria-label="Ask AI Hiring Assistant"
        />
        <button type="submit" className="rc-btn primary" disabled={loading || !prompt.trim()}>
          <RIcon name="send" size={15} /> Ask
        </button>
      </form>
    </section>
  )
}
