import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Card, Tabs, Field, Btn, PageHead, Progress } from '../components/UI.jsx'
import { api } from '../utils/api.js'
import { FEATURE_FLAGS } from '../config/featureFlags.js'

const F = ({ label, ch, ...p }) => <Field label={label}><input {...p} onChange={ch} /></Field>
const SECTIONS = ['Personal', 'Education', 'Skills', 'Experience', 'Projects', 'Links']

const EMPTY_PROFILE = {
  name: '',
  email: '',
  mobile: '',
  city: '',
  headline: '',
  preferredLocations: '',
  about: '',
  publicSlug: '',
  aadhaarMasked: '',
  aadhaarNumber: '',
  hasAadhaar: false,
  education: {
    college: '',
    degree: '',
    branch: '',
    gradYear: '',
    cgpa: '',
    currentSemester: '',
    qualificationLevel: 'Current qualification'
  },
  skills: [],
  experience: [],
  projects: [],
  links: {
    github: '',
    linkedin: '',
    portfolio: '',
    codingProfile: '',
    visibility: 'Public'
  }
}

export default function Profile() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('Personal')
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [loadError, setLoadError] = useState('')
  const [validationError, setValidationError] = useState('')
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState('')
  const [saving, setSaving] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [newSkill, setNewSkill] = useState('')
  const [aadhaarInput, setAadhaarInput] = useState('')

  const [data, setData] = useState(EMPTY_PROFILE)

  useEffect(() => {
    if (!api.getAuthToken?.()) {
      setLoading(false)
      return
    }
    let mounted = true
    api.getProfile().then(prof => {
      if (!mounted || !prof) return
      setData(prev => ({
        ...prev,
        ...prof,
        education: { ...prev.education, ...(prof.education || {}) },
        skills: Array.isArray(prof.skills) ? prof.skills : prev.skills,
        experience: Array.isArray(prof.experience) ? prof.experience : prev.experience,
        projects: Array.isArray(prof.projects) ? prof.projects : prev.projects,
        links: { ...prev.links, ...(prof.links || {}) }
      }))
      setLoadError('')
    }).catch(err => {
      if (mounted) setLoadError(err.message || 'Could not load profile details.')
    }).finally(() => {
      if (mounted) setLoading(false)
    })
    return () => { mounted = false }
  }, [])

  const ch = (k) => (e) => {
    setData(prev => ({ ...prev, [k]: e.target.value }))
    setDirty(true)
    setMsg('')
  }

  const updateEdu = (k) => (e) => {
    setData(prev => ({ ...prev, education: { ...prev.education, [k]: e.target.value } }))
    setDirty(true)
    setMsg('')
  }

  const updateLink = (k) => (e) => {
    setData(prev => ({ ...prev, links: { ...prev.links, [k]: e.target.value } }))
    setDirty(true)
    setMsg('')
  }

  const updateExp = (idx, k, val) => {
    setData(prev => ({
      ...prev,
      experience: prev.experience.map((item, i) => (i === idx ? { ...item, [k]: val } : item))
    }))
    setDirty(true)
    setMsg('')
  }

  const addExp = () => {
    setData(prev => ({
      ...prev,
      experience: [...prev.experience, { company: '', title: '', type: 'Internship', startDate: '', endDate: '', responsibilities: '' }]
    }))
    setDirty(true)
  }

  const removeExp = (idx) => {
    setData(prev => ({ ...prev, experience: prev.experience.filter((_, i) => i !== idx) }))
    setDirty(true)
  }

  const updateProj = (idx, k, val) => {
    setData(prev => ({
      ...prev,
      projects: prev.projects.map((item, i) => (i === idx ? { ...item, [k]: val } : item))
    }))
    setDirty(true)
    setMsg('')
  }

  const addProj = () => {
    setData(prev => ({
      ...prev,
      projects: [...prev.projects, { name: '', tech: '', github: '', demo: '', description: '' }]
    }))
    setDirty(true)
  }

  const removeProj = (idx) => {
    setData(prev => ({ ...prev, projects: prev.projects.filter((_, i) => i !== idx) }))
    setDirty(true)
  }

  const handleSave = async () => {
    setValidationError('')
    const trimmedName = String(data.name || '').trim()
    const trimmedEmail = String(data.email || '').trim()
    const rawAadhaarDigits = aadhaarInput.replace(/\D/g, '')

    if (trimmedName.length < 2) {
      setValidationError('Please enter your full name (at least 2 characters).')
      setTab('Personal')
      return
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setValidationError('Please enter a valid email address.')
      setTab('Personal')
      return
    }
    if (rawAadhaarDigits && rawAadhaarDigits.length !== 12) {
      setValidationError('Aadhaar number must be exactly 12 digits when provided.')
      setTab('Personal')
      return
    }

    setSaving(true)
    setMsg('Saving...')
    try {
      const payload = {
        ...data,
        name: trimmedName,
        email: trimmedEmail,
        ...(rawAadhaarDigits ? { aadhaarNumber: rawAadhaarDigits } : {})
      }
      if (!rawAadhaarDigits) delete payload.aadhaarNumber
      const saved = await api.updateProfile(payload)
      if (saved) {
        setData(prev => ({
          ...prev,
          ...saved,
          education: { ...prev.education, ...(saved.education || {}) },
          links: { ...prev.links, ...(saved.links || {}) }
        }))
      }
      setAadhaarInput('')
      setDirty(false)
      setMsg('Profile & Developer Portfolio saved to database!')
    } catch (err) {
      console.error('Failed to save profile:', err)
      setValidationError(err.message || 'Save failed.')
      setMsg('Save failed.')
    } finally {
      setSaving(false)
    }
  }

  const slug = data.publicSlug || String(data.name || 'candidate').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'candidate'
  const publicUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/u/${slug}`

  const completenessChecks = [
    Boolean(data.name && data.email && data.headline),
    Boolean(data.education?.college && data.education?.degree),
    Array.isArray(data.skills) && data.skills.length >= 3,
    Array.isArray(data.projects) && data.projects.length >= 1,
    Boolean(data.links?.github || data.links?.linkedin || data.links?.portfolio)
  ]
  const completionPct = Math.round((completenessChecks.filter(Boolean).length / completenessChecks.length) * 100)

  const copyPublicUrl = () => {
    if (typeof navigator !== 'undefined') navigator.clipboard?.writeText(publicUrl)
    setCopiedUrl(true)
    setTimeout(() => setCopiedUrl(false), 2500)
  }

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead
        title="My profile & Developer Portfolio"
        sub={
          FEATURE_FLAGS.SHOW_RESUME_STUDIO
            ? 'Everything you add here powers your Resume Studio, ATS scores & Public Profile URL'
            : 'Everything you add here powers your Smart Matches & Public Profile URL'
        }
      >
        <span className="muted" role="status">{dirty ? 'Unsaved changes' : msg || 'All changes saved'}</span>
        <Btn onClick={() => navigate(`/u/${slug}`)}>Preview public profile</Btn>
        <Btn onClick={copyPublicUrl}>{copiedUrl ? '✓ URL Copied' : 'Copy Public URL'}</Btn>
        {FEATURE_FLAGS.SHOW_RESUME_STUDIO && (
          <Link to="/resume-studio" className="btn">Open Resume Studio</Link>
        )}
        <Btn v="primary" disabled={saving || loading} onClick={handleSave}>{saving ? 'Saving...' : 'Save profile'}</Btn>
      </PageHead>

      {loadError && <div className="rc-badge bad" role="alert" style={{ padding: '8px 14px', alignSelf: 'flex-start' }}>{loadError}</div>}
      {validationError && <div className="rc-badge bad" role="alert" style={{ padding: '8px 14px', alignSelf: 'flex-start' }}>{validationError}</div>}

      <Card>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 'min(220px, 100%)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>
              <span>Profile Completeness</span>
              <span>{completionPct}%</span>
            </div>
            <Progress value={completionPct} label={`Profile completeness ${completionPct}%`} />
          </div>
          {loading && <span className="muted" style={{ fontSize: 12 }}>Loading profile...</span>}
        </div>
        <Tabs items={SECTIONS} value={tab} onChange={setTab} />

        {tab === 'Personal' && (
          <div className="form">
            <F ch={ch('name')} label="Full name *" value={data.name || ''} placeholder="Your full name" />
            <F ch={ch('email')} label="Email *" type="email" value={data.email || ''} placeholder="you@example.com" />
            <F ch={ch('mobile')} label="Mobile" value={data.mobile || ''} placeholder="+91 98765 43210" />
            <F ch={ch('city')} label="City, state, country" value={data.city || ''} placeholder="Kolkata, West Bengal, India" />
            <F ch={ch('headline')} label="Professional headline" value={data.headline || ''} placeholder="Full Stack Engineer" />
            <F ch={ch('preferredLocations')} label="Preferred work locations" value={data.preferredLocations || ''} placeholder="Remote, Bengaluru" />
            <F ch={ch('publicSlug')} label="Public Profile Handle (/u/...)" value={data.publicSlug || ''} placeholder="your-handle" />
            <Field label={`Aadhaar KYC (${data.aadhaarMasked || data.aadhaarNumber || 'Not verified'})`}>
              <input
                type="password"
                inputMode="numeric"
                maxLength={12}
                autoComplete="off"
                value={aadhaarInput}
                onChange={(e) => {
                  setAadhaarInput(e.target.value.replace(/\D/g, '').slice(0, 12))
                  setDirty(true)
                }}
                placeholder={data.hasAadhaar || data.aadhaarMasked ? `Verified (${data.aadhaarMasked || data.aadhaarNumber}) · enter 12 digits to update` : 'Enter 12-digit Aadhaar (stored encrypted, shown masked)'}
              />
            </Field>
            <Field label="About you" wide>
              <textarea
                rows="4"
                value={data.about || ''}
                onChange={ch('about')}
                placeholder="Two or three lines about your engineering goals"
              />
            </Field>
          </div>
        )}

        {tab === 'Education' && (
          <div className="form">
            <F ch={updateEdu('college')} label="College or institution" value={data.education?.college || ''} />
            <F ch={updateEdu('degree')} label="Degree" value={data.education?.degree || ''} />
            <F ch={updateEdu('branch')} label="Branch" value={data.education?.branch || ''} />
            <F ch={updateEdu('gradYear')} label="Graduation year" type="number" value={data.education?.gradYear || ''} />
            <F ch={updateEdu('cgpa')} label="CGPA or percentage" value={data.education?.cgpa || ''} />
            <F ch={updateEdu('currentSemester')} label="Current semester" value={data.education?.currentSemester || ''} />
            <Field label="Qualification level">
              <select onChange={updateEdu('qualificationLevel')} value={data.education?.qualificationLevel || 'Current qualification'}>
                <option>Highest qualification</option>
                <option>Current qualification</option>
              </select>
            </Field>
          </div>
        )}

        {tab === 'Skills' && (
          <div className="stack">
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {(data.skills || []).map(sk => (
                <span key={sk} className="rc-badge primary" style={{ padding: '5px 10px', fontSize: 12.5 }}>
                  {sk}
                  <button
                    type="button"
                    onClick={() => {
                      setData(prev => ({ ...prev, skills: prev.skills.filter(x => x !== sk) }))
                      setDirty(true)
                    }}
                    style={{ border: 0, background: 'transparent', cursor: 'pointer', marginLeft: 4, color: '#3A0F34', fontWeight: 800 }}
                    aria-label={`Remove ${sk}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            <div className="row">
              <input
                className="inline"
                value={newSkill}
                onChange={(e) => setNewSkill(e.target.value)}
                placeholder="Add a technical skill (e.g. TypeScript, Docker)"
                aria-label="New skill"
              />
              <Btn
                onClick={() => {
                  const trimmed = newSkill.trim()
                  if (trimmed && !data.skills.includes(trimmed)) {
                    setData(prev => ({ ...prev, skills: [...prev.skills, trimmed] }))
                    setNewSkill('')
                    setDirty(true)
                  }
                }}
              >
                Add skill
              </Btn>
            </div>
          </div>
        )}

        {tab === 'Experience' && (
          <div className="stack" style={{ gap: 16 }}>
            {(data.experience || []).map((exp, idx) => (
              <div key={idx} style={{ padding: 14, borderRadius: 10, border: '1px solid #DDE3E8', background: '#F9FAFB' }}>
                <div className="row between" style={{ marginBottom: 10 }}>
                  <strong>Experience #{idx + 1}</strong>
                  <Btn v="sm danger" onClick={() => removeExp(idx)}>Remove</Btn>
                </div>
                <div className="form">
                  <Field label="Company"><input value={exp.company || ''} onChange={e => updateExp(idx, 'company', e.target.value)} /></Field>
                  <Field label="Job title"><input value={exp.title || ''} onChange={e => updateExp(idx, 'title', e.target.value)} /></Field>
                  <Field label="Employment type">
                    <select value={exp.type || 'Internship'} onChange={e => updateExp(idx, 'type', e.target.value)}>
                      <option>Internship</option>
                      <option>Full-time</option>
                      <option>Freelance</option>
                      <option>Volunteering</option>
                    </select>
                  </Field>
                  <Field label="Start date"><input type="date" value={exp.startDate || ''} onChange={e => updateExp(idx, 'startDate', e.target.value)} /></Field>
                  <Field label="End date"><input type="date" value={exp.endDate || ''} onChange={e => updateExp(idx, 'endDate', e.target.value)} /></Field>
                  <Field label="Responsibilities and achievements" wide>
                    <textarea rows="3" value={exp.responsibilities || ''} onChange={e => updateExp(idx, 'responsibilities', e.target.value)} />
                  </Field>
                </div>
              </div>
            ))}
            <div>
              <Btn v="sm" onClick={addExp}>+ Add Experience</Btn>
            </div>
          </div>
        )}

        {tab === 'Projects' && (
          <div className="stack" style={{ gap: 16 }}>
            {(data.projects || []).map((proj, idx) => (
              <div key={idx} style={{ padding: 14, borderRadius: 10, border: '1px solid #DDE3E8', background: '#F9FAFB' }}>
                <div className="row between" style={{ marginBottom: 10 }}>
                  <strong>Project #{idx + 1}</strong>
                  <Btn v="sm danger" onClick={() => removeProj(idx)}>Remove</Btn>
                </div>
                <div className="form">
                  <Field label="Project name"><input value={proj.name || ''} onChange={e => updateProj(idx, 'name', e.target.value)} /></Field>
                  <Field label="Technologies used"><input value={proj.tech || ''} onChange={e => updateProj(idx, 'tech', e.target.value)} /></Field>
                  <Field label="GitHub link"><input type="url" value={proj.github || ''} onChange={e => updateProj(idx, 'github', e.target.value)} /></Field>
                  <Field label="Live demo link"><input type="url" value={proj.demo || ''} onChange={e => updateProj(idx, 'demo', e.target.value)} /></Field>
                  <Field label="Description and contribution" wide>
                    <textarea rows="3" value={proj.description || ''} onChange={e => updateProj(idx, 'description', e.target.value)} />
                  </Field>
                </div>
              </div>
            ))}
            <div>
              <Btn v="sm" onClick={addProj}>+ Add Project</Btn>
            </div>
          </div>
        )}

        {tab === 'Links' && (
          <div className="form">
            <F ch={updateLink('github')} label="GitHub" type="url" value={data.links?.github || ''} />
            <F ch={updateLink('linkedin')} label="LinkedIn" type="url" value={data.links?.linkedin || ''} />
            <F ch={updateLink('portfolio')} label="Portfolio" type="url" value={data.links?.portfolio || ''} />
            <F ch={updateLink('codingProfile')} label="Coding profile (LeetCode / Codeforces)" type="url" value={data.links?.codingProfile || ''} />
            <Field label="Public Profile Visibility">
              <select value={data.links?.visibility || 'Public'} onChange={updateLink('visibility')}>
                <option value="Public">Public (Anyone with link)</option>
                <option value="Private">Private (Hidden)</option>
              </select>
            </Field>
          </div>
        )}
      </Card>
    </div>
  )
}
