import { useState } from 'react'
import { Card, Field, Chips, Btn, PageHead, Badge } from '../../components/ui.jsx'
import { api } from '../../api.js'

const STEPS = ['Basics', 'Eligibility', 'Logistics', 'Preview & publish']

export default function PostJob() {
  const [step, setStep] = useState(0)
  const [f, setF] = useState({
    title: 'Frontend Engineer',
    dept: 'Engineering',
    companyWebsite: '',
    desc: '',
    responsibilitiesText: '',
    requirementsText: '',
    cgpa: '7.0',
    backlogs: '0',
    minimumBattleArenaLevel: '0',
    exp: '0-2 years',
    salary: '₹6–8 LPA',
    location: 'Kolkata',
    openings: '3',
    deadline: '2026-11-30',
    mode: 'Hybrid',
    type: 'Full-time'
  })
  const [done, setDone] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const input = (k, label, p = {}) => <Field label={label} wide={p.wide}><input value={f[k]} onChange={set(k)} {...p} /></Field>

  const handlePublish = async (isDraft = false) => {
    setSubmitting(true)
    setErrorMsg('')
    setDone('')
    try {
      await api.postJob({
        ...f,
        description: f.desc,
        minimumCGPA: Number(f.cgpa) || 0,
        minimumBattleArenaLevel: Number(f.minimumBattleArenaLevel) || 0,
        responsibilities: f.responsibilitiesText
          ? f.responsibilitiesText.split('\n').map(s => s.trim()).filter(Boolean)
          : [],
        requirements: f.requirementsText
          ? f.requirementsText.split('\n').map(s => s.trim()).filter(Boolean)
          : [],
        status: isDraft ? 'Draft' : 'Active',
        isActive: !isDraft,
        skills: ['React', 'Node.js', 'SQL']
      })
      setDone(isDraft ? 'Saved as draft to backend' : 'Published to backend! Live for all job seekers.')
    } catch (err) {
      console.error('Post job error:', err)
      setErrorMsg(err.message || 'Please sign in with an approved recruiter account to post jobs.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHead title="Post a job" sub="Four short steps to a live job post" />
      <ol className="steps" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''}>
            <span>{i < step ? '✓' : i + 1}</span>{s}
          </li>
        ))}
      </ol>
      <Card>
        {step === 0 && (
          <div className="form">
            {input('title', 'Job title')}
            {input('dept', 'Department')}
            {input('companyWebsite', 'Company website (optional)', { placeholder: 'https://company.com' })}
            <Field label="Role description" wide>
              <textarea rows="3" value={f.desc} onChange={set('desc')} placeholder="What will this person build and own?" />
            </Field>
            <Field label="Key responsibilities (one per line)" wide>
              <textarea rows="2" value={f.responsibilitiesText} onChange={set('responsibilitiesText')} placeholder="Build React UI modules&#10;Write REST API integrations" />
            </Field>
            <Field label="Requirements (one per line)" wide>
              <textarea rows="2" value={f.requirementsText} onChange={set('requirementsText')} placeholder="Strong JS fundamentals&#10;Git & MongoDB basics" />
            </Field>
            <div className="wide">
              <p className="lbl">Required skills</p>
              <Chips items={['React', 'Node.js', 'SQL', 'TypeScript', 'Docker', 'Python']} initial={['React', 'Node.js']} />
            </div>
          </div>
        )}
        {step === 1 && (
          <div className="form">
            {input('cgpa', 'Minimum CGPA')}
            {input('backlogs', 'Maximum backlogs')}
            {input('exp', 'Experience required')}
            {input('minimumBattleArenaLevel', 'Min Battle Arena Level (0 = Open to all)', { type: 'number', min: 0 })}
            <div className="wide">
              <p className="lbl">Mandatory assessments</p>
              <Chips items={['Coding test', 'Technical MCQ', 'Aptitude', 'Logical reasoning']} initial={['Coding test']} />
            </div>
            <div className="wide">
              <p className="lbl">Required documents</p>
              <Chips items={['Resume', 'Marksheet', 'Certificates', 'Portfolio']} initial={['Resume']} />
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="form">
            {input('salary', 'Salary or stipend', { placeholder: 'e.g. 6–8 LPA' })}
            {input('location', 'Location')}
            {input('openings', 'Openings', { type: 'number' })}
            {input('deadline', 'Application deadline', { type: 'date' })}
            <div className="wide">
              <p className="lbl">Job type</p>
              <Chips items={['Full-time', 'Part-time', 'Intern']} initial={['Full-time']} />
            </div>
            <div className="wide">
              <p className="lbl">Work mode</p>
              <Chips items={['On-site', 'Hybrid', 'Remote']} initial={['Hybrid']} />
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="preview">
            <h2>{f.title}</h2>
            <p className="muted">{f.dept} · {f.location} · {f.openings} openings</p>
            <div className="row wrap">
              <Badge tone="info">Min CGPA {f.cgpa}</Badge>
              <Badge>Max backlogs {f.backlogs}</Badge>
              <Badge>{f.exp}</Badge>
              {f.salary && <Badge tone="ok">{f.salary}</Badge>}
            </div>
            <p>{f.desc || 'No description added yet.'}</p>
            {done && <p className="toast" role="status">{done}</p>}
            {errorMsg && <p className="rc-badge bad" role="alert" style={{ padding: '8px 12px', borderRadius: 8 }}>{errorMsg}</p>}
          </div>
        )}
      </Card>
      <div className="row end">
        <Btn onClick={() => handlePublish(true)} disabled={step < 3 || submitting}>Save as draft</Btn>
        {step > 0 && <Btn onClick={() => setStep(step - 1)}>Back</Btn>}
        {step < 3 ? (
          <Btn v="primary" onClick={() => setStep(step + 1)}>Continue</Btn>
        ) : (
          <Btn v="primary" disabled={submitting} onClick={() => handlePublish(false)}>
            {submitting ? 'Publishing...' : 'Publish job'}
          </Btn>
        )}
      </div>
    </>
  )
}
