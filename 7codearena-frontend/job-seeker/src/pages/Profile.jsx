import { useState, useEffect } from 'react'
import { Card, Tabs, Field, Btn, PageHead, Chips } from '../components/ui.jsx'
import { api } from '../api.js'

const F = ({ label, ch, ...p }) => <Field label={label}><input {...p} onChange={ch} /></Field>
const SECTIONS = ['Personal', 'Education', 'Skills', 'Experience', 'Projects', 'Links']

export default function Profile() {
  const [tab, setTab] = useState('Personal')
  const [dirty, setDirty] = useState(false)
  const [msg, setMsg] = useState('')
  const [skills, setSkills] = useState(['React', 'JavaScript', 'SQL'])
  const [s, setS] = useState('')
  const [data, setData] = useState({
    name: 'Aarav Mehta',
    email: 'aarav@example.com',
    mobile: '+91 98765 43210',
    city: 'Kolkata, West Bengal, India',
    headline: 'Frontend developer',
    preferredLocations: 'Kolkata, Remote',
    about: '',
    education: {
      college: 'IIT Kharagpur',
      degree: 'B.Tech',
      branch: 'Computer Science',
      gradYear: '2026',
      cgpa: '8.4',
      currentSemester: '7th',
      qualificationLevel: 'Current qualification'
    }
  })

  useEffect(() => {
    api.getProfile().then(prof => {
      if (prof) {
        setData(prof)
        if (Array.isArray(prof.skills)) setSkills(prof.skills)
      }
    }).catch(() => {})
  }, [])

  const ch = (k) => (e) => {
    setData({ ...data, [k]: e.target.value })
    setDirty(true)
    setMsg('')
  }

  const handleSave = async () => {
    setDirty(false)
    setMsg('Saving...')
    try {
      await api.updateProfile({ ...data, skills })
      setMsg('Profile saved to database!')
    } catch (err) {
      console.error('Failed to save profile:', err)
      setMsg('Save failed.')
    }
  }

  return (
    <>
      <PageHead title="My profile" sub="Employers see what you add here">
        <span className="muted" role="status">{dirty ? 'Unsaved changes' : msg || 'All changes saved'}</span>
        <Btn>Preview public profile</Btn>
        <Btn>Download summary</Btn>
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
            <Field label="About you" wide>
              <textarea
                rows="4"
                value={data.about || ''}
                onChange={ch('about')}
                placeholder="Two or three lines about your goals"
              />
            </Field>
          </div>
        )}
        {tab === 'Education' && (
          <div className="form">
            <F ch={(e) => { setData({ ...data, education: { ...data.education, college: e.target.value } }); setDirty(true) }} label="College or institution" value={data.education?.college || ''} />
            <F ch={(e) => { setData({ ...data, education: { ...data.education, degree: e.target.value } }); setDirty(true) }} label="Degree" value={data.education?.degree || 'B.Tech'} />
            <F ch={(e) => { setData({ ...data, education: { ...data.education, branch: e.target.value } }); setDirty(true) }} label="Branch" value={data.education?.branch || 'Computer Science'} />
            <F ch={(e) => { setData({ ...data, education: { ...data.education, gradYear: e.target.value } }); setDirty(true) }} label="Graduation year" type="number" value={data.education?.gradYear || 2026} />
            <F ch={(e) => { setData({ ...data, education: { ...data.education, cgpa: e.target.value } }); setDirty(true) }} label="CGPA or percentage" value={data.education?.cgpa || '8.4'} />
            <F ch={(e) => { setData({ ...data, education: { ...data.education, currentSemester: e.target.value } }); setDirty(true) }} label="Current semester" value={data.education?.currentSemester || ''} />
            <Field label="Qualification level">
              <select onChange={(e) => { setData({ ...data, education: { ...data.education, qualificationLevel: e.target.value } }); setDirty(true) }} value={data.education?.qualificationLevel || 'Current qualification'}>
                <option>Highest qualification</option>
                <option>Current qualification</option>
              </select>
            </Field>
          </div>
        )}
        {tab === 'Skills' && (
          <div className="stack">
            <Chips items={skills} initial={skills} />
            <div className="row">
              <input
                className="inline"
                value={s}
                onChange={(e) => setS(e.target.value)}
                placeholder="Add a skill"
                aria-label="New skill"
              />
              <Btn onClick={() => { if (s.trim()) { setSkills([...skills, s.trim()]); setS(''); setDirty(true) } }}>
                Add skill
              </Btn>
            </div>
          </div>
        )}
        {tab === 'Experience' && (
          <div className="form">
            <F ch={() => setDirty(true)} label="Company" defaultValue="Tech Innovators" />
            <F ch={() => setDirty(true)} label="Job title" defaultValue="Frontend Intern" />
            <Field label="Employment type">
              <select onChange={() => setDirty(true)}>
                <option>Internship</option>
                <option>Full-time</option>
                <option>Freelance</option>
                <option>Volunteering</option>
              </select>
            </Field>
            <F ch={() => setDirty(true)} label="Start date" type="date" defaultValue="2025-05-01" />
            <F ch={() => setDirty(true)} label="End date" type="date" defaultValue="2025-08-01" />
            <Field label="Responsibilities and achievements" wide>
              <textarea rows="3" onChange={() => setDirty(true)} defaultValue="Engineered responsive UI components with React." />
            </Field>
          </div>
        )}
        {tab === 'Projects' && (
          <div className="form">
            <F ch={() => setDirty(true)} label="Project name" defaultValue="7CodeArena Portal" />
            <F ch={() => setDirty(true)} label="Technologies used" defaultValue="React, Node.js, Express" />
            <F ch={() => setDirty(true)} label="GitHub link" type="url" defaultValue="https://github.com/aarav/7codearena" />
            <F ch={() => setDirty(true)} label="Live demo link" type="url" defaultValue="https://codearena.dev" />
            <Field label="Description and your contribution" wide>
              <textarea rows="3" onChange={() => setDirty(true)} defaultValue="Full stack recruitment and job seeker arena." />
            </Field>
          </div>
        )}
        {tab === 'Links' && (
          <div className="form">
            <F ch={() => setDirty(true)} label="GitHub" type="url" defaultValue="https://github.com/aarav" />
            <F ch={() => setDirty(true)} label="LinkedIn" type="url" defaultValue="https://linkedin.com/in/aarav-mehta" />
            <F ch={() => setDirty(true)} label="Portfolio" type="url" defaultValue="https://aarav.dev" />
            <F ch={() => setDirty(true)} label="Coding profile" type="url" defaultValue="https://leetcode.com/aarav" />
            <Field label="Who can see these links?">
              <select onChange={() => setDirty(true)}>
                <option>Public</option>
                <option>Private</option>
              </select>
            </Field>
          </div>
        )}
      </Card>
    </>
  )
}
