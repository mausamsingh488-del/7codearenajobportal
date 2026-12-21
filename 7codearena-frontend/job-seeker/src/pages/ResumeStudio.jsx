import { useState, useEffect } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { api } from '../utils/api.js'
import { RIcon } from '../components/recruiter/RecruiterIcons.jsx'

export default function ResumeStudio() {
  const { jobs = [], profile } = useOutletContext() || {}
  const [tab, setTab] = useState('builder') // 'builder' | 'ats' | 'portfolio'
  const [profiles, setProfiles] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [draft, setDraft] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiBullets, setAiBullets] = useState([])
  const [toast, setToast] = useState('')
  const [skillInput, setSkillInput] = useState('')

  // ATS Analyzer state
  const [atsJobId, setAtsJobId] = useState('')
  const [atsCustomJd, setAtsCustomJd] = useState('')
  const [atsCustomText, setAtsCustomText] = useState('')
  const [atsResult, setAtsResult] = useState(null)
  const [atsBusy, setAtsBusy] = useState(false)

  const showNotice = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 3500)
  }

  const loadProfiles = async () => {
    try {
      const list = await api.getResumeProfiles()
      if (Array.isArray(list) && list.length) {
        setProfiles(list)
        const def = list.find(p => p.isDefault) || list[0]
        setActiveId(def.id)
        setDraft(def)
      }
    } catch (err) {
      console.warn('Resume profiles load notice:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadProfiles()
  }, [])

  const selectProfile = (p) => {
    setActiveId(p.id)
    setDraft(p)
    setAiBullets([])
  }

  const handleSave = async () => {
    if (!draft || !activeId) return
    if (!String(draft.title || '').trim() || !String(draft.targetRole || '').trim()) {
      showNotice('Resume title and target role are required.')
      return
    }
    setSaving(true)
    try {
      const updated = await api.updateResumeProfile(activeId, draft)
      setProfiles(prev => prev.map(p => (p.id === activeId ? updated : (draft.isDefault ? { ...p, isDefault: false } : p))))
      setDraft(updated)
      showNotice('Resume profile saved to database!')
    } catch (err) {
      showNotice(`Save failed: ${err.message}`)
    } finally {
      setSaving(false)
    }
  }

  const handleCreateRoleResume = async () => {
    const base = draft || {}
    const roleLabel = window.prompt('Target role for the new resume profile (e.g. Full Stack Developer, Data Analyst):', 'Full Stack Developer')
    if (!roleLabel || !roleLabel.trim()) return
    try {
      const created = await api.createResumeProfile({
        ...base,
        id: undefined,
        title: `${roleLabel.trim()} Resume`,
        targetRole: roleLabel.trim(),
        isDefault: false
      })
      setProfiles(prev => [created, ...prev])
      setActiveId(created.id)
      setDraft(created)
      showNotice(`Created "${created.title}"!`)
    } catch (err) {
      showNotice(`Could not create profile: ${err.message}`)
    }
  }

  const handleDeleteProfile = async (id) => {
    if (profiles.length <= 1) return showNotice('Keep at least one resume profile.')
    try {
      await api.deleteResumeProfile(id)
      const remaining = profiles.filter(p => p.id !== id)
      setProfiles(remaining)
      setActiveId(remaining[0].id)
      setDraft(remaining[0])
      showNotice('Resume profile removed.')
    } catch (err) {
      showNotice(`Could not delete resume profile: ${err.message}`)
    }
  }

  const handleAiGenerate = async () => {
    if (!draft || aiBusy) return
    setAiBusy(true)
    try {
      const res = await api.aiGenerateResume({
        targetRole: draft.targetRole,
        skills: draft.skills,
        experience: draft.experience,
        projects: draft.projects,
        education: draft.education
      })
      if (res.summary) setDraft(prev => ({ ...prev, summary: res.summary }))
      if (Array.isArray(res.bullets)) setAiBullets(res.bullets)
      showNotice('AI tailored summary & quantified bullet suggestions generated!')
    } catch (err) {
      showNotice(`AI assist error: ${err.message}`)
    } finally {
      setAiBusy(false)
    }
  }

  const handleRunAts = async (e) => {
    e.preventDefault()
    setAtsBusy(true)
    try {
      const res = await api.analyzeAts({
        resumeProfileId: activeId,
        resumeText: atsCustomText,
        jobId: atsJobId || undefined,
        targetJobDescription: atsCustomJd
      })
      setAtsResult(res)
    } catch (err) {
      showNotice(`ATS analysis failed: ${err.message}`)
    } finally {
      setAtsBusy(false)
    }
  }

  const addMissingKeywordToDraft = (kw) => {
    if (!draft) return
    if (!(draft.skills || []).some(s => s.toLowerCase() === kw.toLowerCase())) {
      setDraft(prev => ({ ...prev, skills: [...(prev.skills || []), kw] }))
      showNotice(`Added "${kw}" to active resume skills — remember to Save!`)
    }
  }

  const slug = profile?.publicSlug || String(profile?.name || draft?.fullName || 'candidate').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'candidate'

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div className="rc-welcome no-print">
        <div>
          <span className="rc-welcome-eyebrow"><RIcon name="layers" size={12} /> Resume &amp; Portfolio Studio</span>
          <h1>AI Resume Builder, ATS Analyzer &amp; Profiles</h1>
          <p>Maintain role-tailored resumes, optimize ATS keyword match against live jobs, and export clean PDFs.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className={`rc-btn sm ${tab === 'builder' ? 'primary' : ''}`} onClick={() => setTab('builder')}>
            Resume Builder ({profiles.length})
          </button>
          <button type="button" className={`rc-btn sm ${tab === 'ats' ? 'primary' : ''}`} onClick={() => setTab('ats')}>
            ATS Analyzer
          </button>
          <button type="button" className={`rc-btn sm ${tab === 'portfolio' ? 'primary' : ''}`} onClick={() => setTab('portfolio')}>
            Developer Portfolio
          </button>
          <Link to={`/u/${slug}`} className="rc-btn sm accent">Public Profile URL</Link>
        </div>
      </div>

      {toast && <div className="rc-badge ok no-print" role="status" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>{toast}</div>}

      {/* TAB 1: MULTIPLE RESUME PROFILES + AI BUILDER + PDF EXPORT */}
      {tab === 'builder' && (
        loading || !draft ? (
          <section className="rc-card"><p className="muted">Loading Resume Studio...</p></section>
        ) : (
          <>
            {/* Multiple Resume Profiles Bar */}
            <section className="rc-card no-print">
              <div className="rc-card-head">
                <div>
                  <h2 className="rc-card-title">Multiple Resume Profiles</h2>
                  <div className="rc-card-sub">Switch between tailored resumes for different job roles</div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="rc-btn sm" onClick={handleCreateRoleResume}>+ New Role Resume</button>
                  <button type="button" className="rc-btn sm accent" onClick={handleAiGenerate} disabled={aiBusy}>
                    <RIcon name="sparkles" size={13} /> {aiBusy ? 'Tailoring...' : 'AI Tailor Summary & Bullets'}
                  </button>
                  <button type="button" className="rc-btn sm primary" onClick={handleSave} disabled={saving}>
                    {saving ? 'Saving...' : 'Save Resume'}
                  </button>
                  <button type="button" className="rc-btn sm" onClick={() => window.print()}>
                    Download PDF
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {profiles.map(p => (
                  <div key={p.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <button
                      type="button"
                      className={`rc-btn sm ${p.id === activeId ? 'primary' : ''}`}
                      onClick={() => selectProfile(p)}
                    >
                      {p.title} {p.isDefault ? '★' : ''}
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        className="rc-btn sm danger"
                        onClick={() => handleDeleteProfile(p.id)}
                        title="Delete profile"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Editor + Live A4 Sheet Preview */}
            <div className="rc-grid-2" style={{ alignItems: 'start' }}>
              {/* Left Editor */}
              <section className="rc-card no-print">
                <h2 className="rc-card-title">Edit Tailored Content</h2>
                <div className="form">
                  <label className="field">
                    <span>Profile Title</span>
                    <input value={draft.title || ''} onChange={e => setDraft({ ...draft, title: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>Target Job Role</span>
                    <input value={draft.targetRole || ''} onChange={e => setDraft({ ...draft, targetRole: e.target.value })} />
                  </label>
                  <label className="field">
                    <span>Template Style</span>
                    <select value={draft.template || 'modern'} onChange={e => setDraft({ ...draft, template: e.target.value })}>
                      <option value="modern">Modern Plum Accent</option>
                      <option value="classic">Clean ATS Classic</option>
                      <option value="compact">Compact Engineering</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Default Resume?</span>
                    <select value={draft.isDefault ? 'yes' : 'no'} onChange={e => setDraft({ ...draft, isDefault: e.target.value === 'yes' })}>
                      <option value="yes">Yes (Default)</option>
                      <option value="no">No (Role-specific)</option>
                    </select>
                  </label>
                  <label className="field wide">
                    <span>Professional Summary</span>
                    <textarea rows="3" value={draft.summary || ''} onChange={e => setDraft({ ...draft, summary: e.target.value })} />
                  </label>
                </div>

                {aiBullets.length > 0 && (
                  <div style={{ padding: 12, borderRadius: 9, background: '#ECF8FF', border: '1px solid #BFE9FF', fontSize: 12.5 }}>
                    <strong style={{ color: '#3A0F34' }}>AI Suggested Impact Bullets:</strong>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                      {aiBullets.map((b, i) => <li key={i} style={{ marginBottom: 4 }}>{b}</li>)}
                    </ul>
                  </div>
                )}

                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Skills Included</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {(draft.skills || []).map(sk => (
                      <span key={sk} className="rc-skill-chip">
                        {sk}{' '}
                        <button
                          type="button"
                          onClick={() => setDraft(prev => ({ ...prev, skills: prev.skills.filter(s => s !== sk) }))}
                          style={{ border: 0, background: 'transparent', cursor: 'pointer', fontWeight: 800 }}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="inline"
                      value={skillInput}
                      onChange={e => setSkillInput(e.target.value)}
                      placeholder="Add skill to this resume..."
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      className="rc-btn sm"
                      onClick={() => {
                        const v = skillInput.trim()
                        if (v && !(draft.skills || []).includes(v)) {
                          setDraft(prev => ({ ...prev, skills: [...(prev.skills || []), v] }))
                          setSkillInput('')
                        }
                      }}
                    >
                      Add
                    </button>
                  </div>
                </div>
              </section>

              {/* Right Live Printable A4 Sheet */}
              <section className={`sk-resume-sheet tpl-${draft.template || 'modern'}`} aria-label="Resume Preview">
                <div className="sk-res-header">
                  <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#101828' }}>{draft.fullName || 'Aarav Mehta'}</h2>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#3A0F34', marginTop: 2 }}>{draft.targetRole}</div>
                  <div style={{ fontSize: 11.5, color: '#475467', marginTop: 4 }}>
                    {[draft.email, draft.phone, draft.location].filter(Boolean).join(' · ')}
                  </div>
                  {(draft.links?.github || draft.links?.linkedin || draft.links?.portfolio) && (
                    <div style={{ fontSize: 11, color: '#0B557A', marginTop: 3 }}>
                      {[draft.links.github, draft.links.linkedin, draft.links.portfolio].filter(Boolean).join(' | ')}
                    </div>
                  )}
                </div>

                {draft.summary && (
                  <>
                    <div className="sk-res-sec-title">Summary</div>
                    <p style={{ fontSize: 12.5, margin: 0, color: '#344054' }}>{draft.summary}</p>
                  </>
                )}

                <div className="sk-res-sec-title">Technical Skills</div>
                <p style={{ fontSize: 12.5, margin: 0, color: '#101828', fontWeight: 600 }}>
                  {(draft.skills || []).join(' · ')}
                </p>

                {(draft.experience || []).length > 0 && (
                  <>
                    <div className="sk-res-sec-title">Experience</div>
                    {draft.experience.map((ex, i) => (
                      <div key={i} style={{ marginBottom: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                          <strong>{ex.title} · {ex.company}</strong>
                          <span style={{ color: '#667085' }}>{ex.startDate} – {ex.endDate || 'Present'}</span>
                        </div>
                        <p style={{ fontSize: 12, color: '#344054', margin: '2px 0 0' }}>{ex.responsibilities}</p>
                      </div>
                    ))}
                  </>
                )}

                {(draft.projects || []).length > 0 && (
                  <>
                    <div className="sk-res-sec-title">Projects</div>
                    {draft.projects.map((p, i) => (
                      <div key={i} style={{ marginBottom: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                          <strong>{p.name}</strong>
                          <span style={{ color: '#3A0F34', fontWeight: 600 }}>{p.tech}</span>
                        </div>
                        <p style={{ fontSize: 12, color: '#344054', margin: '2px 0 0' }}>{p.description}</p>
                        {(p.github || p.demo) && (
                          <div style={{ fontSize: 11, color: '#0B557A' }}>
                            {[p.github, p.demo].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </div>
                    ))}
                  </>
                )}

                {draft.education?.college && (
                  <>
                    <div className="sk-res-sec-title">Education</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <strong>{draft.education.degree} in {draft.education.branch} · {draft.education.college}</strong>
                      <span>Class of {draft.education.gradYear} {draft.education.cgpa ? `· CGPA ${draft.education.cgpa}` : ''}</span>
                    </div>
                  </>
                )}
              </section>
            </div>
          </>
        )
      )}

      {/* TAB 2: ATS RESUME ANALYZER */}
      {tab === 'ats' && (
        <div className="rc-grid-main">
          <section className="rc-card">
            <h2 className="rc-card-title">ATS Resume Analyzer</h2>
            <p className="rc-card-sub">Compare your resume against any live 7CodeArena job or a pasted job description.</p>
            <form onSubmit={handleRunAts} className="form one">
              <label className="field">
                <span>1. Choose Resume Profile to Analyze</span>
                <select value={activeId || ''} onChange={e => setActiveId(Number(e.target.value))}>
                  {profiles.map(p => <option key={p.id} value={p.id}>{p.title} ({p.targetRole})</option>)}
                </select>
              </label>
              <label className="field">
                <span>2. Target 7CodeArena Job (Optional)</span>
                <select value={atsJobId} onChange={e => setAtsJobId(e.target.value)}>
                  <option value="">-- Use Custom Job Description Below --</option>
                  {jobs.map(j => <option key={j.id} value={j.id}>{j.title} at {j.company}</option>)}
                </select>
              </label>
              <label className="field">
                <span>3. Or Paste Target Job Description</span>
                <textarea rows="4" value={atsCustomJd} onChange={e => setAtsCustomJd(e.target.value)} placeholder="Paste required skills, tools, and responsibilities..." />
              </label>
              <label className="field">
                <span>4. Extra Resume Text / Notes (Optional)</span>
                <textarea rows="3" value={atsCustomText} onChange={e => setAtsCustomText(e.target.value)} placeholder="Paste additional resume bullets if not yet saved in your profile..." />
              </label>
              <div>
                <button type="submit" className="rc-btn primary" disabled={atsBusy}>
                  {atsBusy ? 'Analyzing...' : 'Run ATS Compatibility Check'}
                </button>
              </div>
            </form>
          </section>

          <section className="rc-card">
            <h2 className="rc-card-title">ATS Analysis Report</h2>
            {!atsResult ? (
              <div style={{ padding: 32, textAlign: 'center', color: '#667085', fontSize: 13 }}>
                Select a target job or paste a job description and click &quot;Run ATS Compatibility Check&quot;.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 14, borderRadius: 10, background: '#F4F7FA', border: '1px solid #DDE3E8' }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#667085', fontWeight: 600 }}>ATS Match Score · {atsResult.targetTitle}</div>
                    <div style={{ fontSize: 30, fontWeight: 800, color: '#3A0F34' }}>{atsResult.atsScore}/100</div>
                  </div>
                  <span className={`rc-badge ${atsResult.atsScore >= 75 ? 'ok' : 'warn'}`}>
                    {atsResult.atsScore >= 75 ? 'ATS Ready' : 'Needs Tailoring'}
                  </span>
                </div>

                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Section Breakdown</div>
                  {(atsResult.sectionScores || []).map(sec => (
                    <div key={sec.section} style={{ marginBottom: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <span>{sec.section}</span>
                        <strong>{sec.score}% · {sec.status}</strong>
                      </div>
                      <div className="sk-progress-track" style={{ marginTop: 3 }}>
                        <div className="sk-progress-fill" style={{ width: `${sec.score}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Matched Keywords ({atsResult.matchedKeywords.length})</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {atsResult.matchedKeywords.map(k => <span key={k} className="rc-badge ok">✓ {k}</span>)}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>Missing Keywords ({atsResult.missingKeywords.length})</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {atsResult.missingKeywords.length === 0 ? (
                      <span className="muted">All detected keywords are covered!</span>
                    ) : (
                      atsResult.missingKeywords.map(k => (
                        <button
                          key={k}
                          type="button"
                          className="rc-btn sm"
                          onClick={() => addMissingKeywordToDraft(k)}
                          title="Add keyword to active resume profile"
                        >
                          + {k}
                        </button>
                      ))
                    )}
                  </div>
                </div>

                <div style={{ padding: 12, borderRadius: 9, background: '#FFFAEB', border: '1px solid #FEDF89', fontSize: 12.5 }}>
                  <strong>Actionable Suggestions:</strong>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {atsResult.suggestions.map((s, i) => <li key={i}>{s}</li>)}
                  </ul>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: DEVELOPER PORTFOLIO OVERVIEW */}
      {tab === 'portfolio' && (
        <section className="rc-card">
          <div className="rc-card-head">
            <div>
              <h2 className="rc-card-title">Developer Portfolio &amp; Shareable Profile Link</h2>
              <div className="rc-card-sub">Shareable URL: <code>{window.location.origin}/u/{slug}</code></div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Link to="/profile" className="rc-btn sm">Edit Portfolio</Link>
              <Link to={`/u/${slug}`} className="rc-btn sm primary">View Live Public Page</Link>
            </div>
          </div>

          <div className="rc-grid-2">
            {(profile?.projects || draft?.projects || []).map((p, idx) => (
              <article key={idx} className="rc-cand-card">
                <div className="rc-cand-top">
                  <strong>{p.name}</strong>
                  <span className="rc-badge primary">{p.tech}</span>
                </div>
                <p style={{ fontSize: 12.5, color: '#475467', margin: 0 }}>{p.description}</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  {p.github && <a href={p.github} target="_blank" rel="noreferrer" className="rc-btn sm">GitHub Repo</a>}
                  {p.demo && <a href={p.demo} target="_blank" rel="noreferrer" className="rc-btn sm accent">Live Demo</a>}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
