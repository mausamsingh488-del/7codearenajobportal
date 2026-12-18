import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Card, Tabs, Field, Btn, PageHead } from '../components/UI.jsx'
import { api } from '../utils/api.js'

const F = ({ label, ch, ...p }) => <Field label={label}><input {...p} onChange={ch} /></Field>
const SECTIONS = ['Personal', 'Education', 'Skills', 'Experience', 'Projects', 'Links']

export default function Profile() {
  const navigate = useNavigate()
  const [tab, setTab] = useState('Personal')
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState('')
  const [copiedUrl, setCopiedUrl] = useState(false)
  const [newSkill, setNewSkill] = useState('')

  const [data, setData] = useState({
    name: 'Aarav Mehta',
    email: 'aarav@example.com',
    mobile: '+91 98765 43210',
    city: 'Kolkata, West Bengal, India',
    headline: 'Frontend developer',
    preferredLocations: 'Kolkata, Remote',
    about: '',
    publicSlug: 'aarav-mehta',
    education: {
      college: 'IIT Kharagpur',
      degree: 'B.Tech',
      branch: 'Computer Science',
      gradYear: '2026',
      cgpa: '8.4',
      currentSemester: '7th',
      qualificationLevel: 'Current qualification'
    },
    skills: ['React', 'JavaScript', 'SQL', 'CSS', 'Node.js'],
    experience: [
      {
        company: 'Tech Innovators',
        title: 'Frontend Intern',
        type: 'Internship',
        startDate: '2025-05-01',
        endDate: '2025-08-01',
        responsibilities: 'Engineered responsive UI components with React.'
      }
    ],
    projects: [
      {
        name: '7CodeArena Portal',
        tech: 'React, Node.js, Express',
        github: 'https://github.com/aarav/7codearena',
        demo: 'https://codearena.dev',
        description: 'Full stack recruitment and job seeker arena.'
      }
    ],
    links: {
      github: 'https://github.com/aarav',
      linkedin: 'https://linkedin.com/in/aarav-mehta',
      portfolio: 'https://aarav.dev',
      codingProfile: 'https://leetcode.com/aarav',
      visibility: 'Public'
    }
  })

  useEffect(() => {
    api.getProfile().then(prof => {
      if (prof && prof.name) {
        setData(prev => ({
          ...prev,
          ...prof,
          education: { ...prev.education, ...(prof.education || {}) },
          skills: Array.isArray(prof.skills) ? prof.skills : prev.skills,
          experience: Array.isArray(prof.experience) ? prof.experience : prev.experience,
          projects: Array.isArray(prof.projects) ? prof.projects : prev.projects,
          links: { ...prev.links, ...(prof.links || {}) }
        }))
      }
    }).catch(() => {})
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
    setDirty(false)
    setMsg('Saving...')
    try {
      const saved = await api.updateProfile(data)
      if (saved) setData(prev => ({ ...prev, ...saved }))
      setMsg('Profile & Developer Portfolio saved to database!')
    } catch (err) {
      console.error('Failed to save profile:', err)
      setMsg('Save failed.')
    }
  }

  const slug = data.publicSlug || String(data.name || 'candidate').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const publicUrl = `${window.location.origin}/u/${slug}`

  const copyPublicUrl = () => {
    navigator.clipboard?.writeText(publicUrl)
    setCopiedUrl(true)
    setTimeout(() => setCopiedUrl(false), 2500)
  }

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="My profile & Developer Portfolio" sub="Everything you add here powers your Resume Studio, ATS scores & Public Profile URL">
        <span className="muted" role="status">{dirty ? 'Unsaved changes' : msg || 'All changes saved'}</span>
        <Btn onClick={() => navigate(`/u/${slug}`)}>Preview public profile</Btn>
        <Btn onClick={copyPublicUrl}>{copiedUrl ? '✓ URL Copied' : 'Copy Public URL'}</Btn>
        <Link to="/resume-studio" className="btn">Open Resume Studio</Link>
        <Btn v="primary" onClick={handleSave}>Save profile</Btn>
      </PageHead>

      <Card>
        <Tabs items={SECTIONS} value={tab} onChange={setTab} />

        {tab === 'Personal' && (
          <div className="form">
            <F ch={ch('name')} label="Full name" value={data.name || ''} />
            <F ch={ch('email')} label="Email" type="email" value={data.email || ''} />
            <F ch={ch('mobile')} label="Mobile" value={data.mobile || ''} />
            <F ch={ch('city')} label="City, state, country" value={data.city || ''} />
            <F ch={ch('headline')} label="Professional headline" value={data.headline || ''} />
            <F ch={ch('preferredLocations')} label="Preferred work locations" value={data.preferredLocations || ''} />
            <F ch={ch('publicSlug')} label="Public Profile Handle (/u/...)" value={data.publicSlug || ''} />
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
