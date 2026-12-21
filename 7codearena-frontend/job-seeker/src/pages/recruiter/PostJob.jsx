import { useState } from 'react'
import { useOutletContext, useNavigate } from 'react-router-dom'
import { Card, Field, Chips, Btn, PageHead, Badge } from '../../components/UI.jsx'
import { api, getAuthToken } from '../../utils/api.js'
import {
  EMPLOYMENT_TYPES,
  WORK_MODES,
  EXPERIENCE_LEVELS,
  JOB_CATEGORIES,
  SKILLS,
  PERKS,
  TAGS,
  COURSES,
  BRANCHES,
  BATCH_YEARS,
  CURRENCIES
} from '../../utils/jobConstants.js'

const STEPS = ['Basic & Company', 'Eligibility & Arena', 'Compensation & Logistics', 'Preview & Publish']

export default function PostJob({ basePath = '/recruiter' }) {
  const ctx = useOutletContext() || {}
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [customSkill, setCustomSkill] = useState('')
  const [f, setF] = useState({
    title: 'Full Stack Software Engineer',
    company: '7CodeArena',
    companyLogo: '',
    companyWebsite: 'https://7codearena.com',
    companyDescription: '',
    category: 'Software Development',
    dept: 'Engineering',
    description: '',
    responsibilitiesText: '',
    requirementsText: '',
    skills: ['React', 'Node.js', 'MongoDB'],
    perks: ['Flexible Working Hours', 'Mentorship Program'],
    tags: ['Fresher Friendly'],
    minimumCGPA: '6.5',
    backlogs: '0',
    experienceLevel: 'Fresher',
    eligibleCourses: ['B.Tech', 'BE', 'MCA'],
    eligibleBranches: ['Computer Science', 'Information Technology'],
    eligibleBatches: ['2025', '2026'],
    minimumAge: '18',
    maximumAge: '30',
    minimumBattleArenaLevel: '0',
    employmentType: 'Full-Time',
    workMode: 'Remote',
    location: 'Bengaluru / Remote',
    openings: '3',
    salaryMin: '600000',
    salaryMax: '1000000',
    salaryCurrency: 'INR',
    salaryLabel: '₹6–10 LPA',
    internshipDuration: '6',
    internshipDurationUnit: 'Months',
    workingHoursPerDay: '8',
    workingDaysPerWeek: '5',
    expiryDurationDays: 30,
    applicationDeadline: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    externalApplication: false,
    applyLink: '',
    featured: false,
    verified: true,
    isActive: true,
    publishStatus: 'Active'
  })

  const [done, setDone] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const set = (k) => (e) => {
    const val = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setF((prev) => ({ ...prev, [k]: val }))
  }

  const addCustomSkill = () => {
    const s = customSkill.trim()
    if (!s) return
    if (!f.skills.includes(s)) {
      setF((prev) => ({ ...prev, skills: [...prev.skills, s] }))
    }
    setCustomSkill('')
  }

  const buildPayload = (isDraft = false) => {
    const salMin = Number(f.salaryMin) || 0
    const salMax = Number(f.salaryMax) || 0
    const formattedPay = f.salaryLabel.trim() || (
      salMin && salMax
        ? (f.employmentType === 'Internship'
            ? `₹${salMin.toLocaleString('en-IN')}–${salMax.toLocaleString('en-IN')}/mo`
            : `${f.salaryCurrency} ${(salMin / 100000).toFixed(1).replace(/\.0$/, '')}–${(salMax / 100000).toFixed(1).replace(/\.0$/, '')} LPA`)
        : 'Competitive'
    )

    return {
      title: f.title.trim(),
      company: f.company.trim() || '7CodeArena',
      companyLogo: f.companyLogo.trim(),
      companyWebsite: f.companyWebsite.trim(),
      companyDescription: f.companyDescription.trim(),
      category: f.category,
      dept: f.dept || f.category,
      description: f.description.trim() || `Join ${f.company} as ${f.title}.`,
      desc: f.description.trim() || `Join ${f.company} as ${f.title}.`,
      responsibilities: f.responsibilitiesText.split('\n').map(s => s.trim()).filter(Boolean),
      requirements: f.requirementsText.split('\n').map(s => s.trim()).filter(Boolean),
      skills: f.skills,
      perks: f.perks,
      tags: f.tags,
      employmentType: f.employmentType,
      type: f.employmentType,
      workMode: f.workMode,
      mode: f.workMode === 'Onsite' ? 'On-site' : f.workMode,
      experienceLevel: f.experienceLevel,
      expLevel: f.experienceLevel,
      exp: f.experienceLevel,
      location: f.location.trim() || 'Remote',
      loc: f.location.trim() || 'Remote',
      openings: Math.max(1, Number(f.openings) || 1),
      salaryMin: salMin,
      salaryMax: salMax,
      salaryCurrency: f.salaryCurrency,
      pay: formattedPay,
      salary: formattedPay,
      internshipDuration: f.employmentType === 'Internship' ? (Number(f.internshipDuration) || 0) : 0,
      internshipDurationUnit: f.internshipDurationUnit,
      workingHoursPerDay: Number(f.workingHoursPerDay) || 8,
      workingDaysPerWeek: Number(f.workingDaysPerWeek) || 5,
      minimumCGPA: Number(f.minimumCGPA) || 0,
      cgpa: f.minimumCGPA,
      backlogs: f.backlogs,
      eligibleCourses: f.eligibleCourses,
      eligibleBranches: f.eligibleBranches,
      eligibleBatches: f.eligibleBatches.map(Number).filter(n => !Number.isNaN(n)),
      minimumAge: Number(f.minimumAge) || 18,
      maximumAge: Number(f.maximumAge) || 100,
      minimumBattleArenaLevel: Number(f.minimumBattleArenaLevel) || 0,
      expiryDurationDays: Number(f.expiryDurationDays) || 30,
      applicationDeadline: f.applicationDeadline,
      deadline: f.applicationDeadline,
      externalApplication: Boolean(f.externalApplication),
      applyLink: f.externalApplication ? f.applyLink.trim() : '',
      featured: Boolean(f.featured),
      verified: Boolean(f.verified),
      isActive: isDraft ? false : (f.publishStatus === 'Active' && Boolean(f.isActive)),
      status: isDraft ? 'Draft' : (f.publishStatus || (f.isActive ? 'Active' : 'Paused'))
    }
  }

  const handlePublish = async (isDraft = false) => {
    setErrorMsg('')
    setDone('')
    if (!f.title.trim()) {
      setErrorMsg('Job title is required.')
      return
    }
    if (!f.company.trim()) {
      setErrorMsg('Company name is required.')
      return
    }
    const salMin = Number(f.salaryMin) || 0
    const salMax = Number(f.salaryMax) || 0
    if (salMin < 0 || salMax < 0) {
      setErrorMsg('Salary values cannot be negative.')
      return
    }
    if (salMax > 0 && salMin > salMax) {
      setErrorMsg('Maximum salary must be greater than or equal to minimum salary.')
      return
    }
    if (f.externalApplication) {
      const link = f.applyLink.trim()
      if (!link || !/^https?:\/\//i.test(link)) {
        setErrorMsg('External application link must start with http:// or https://.')
        return
      }
    }
    setSubmitting(true)
    const payload = buildPayload(isDraft)
    try {
      if (getAuthToken() && api.createJobMain) {
        try {
          await api.createJobMain(payload)
        } catch (primaryErr) {
          // Only fall back to legacy /api/jobs if main route is missing (404); surface validation/auth/quota errors
          if (primaryErr?.status === 404 && api.postJob) {
            await api.postJob(payload)
          } else {
            throw primaryErr
          }
        }
      } else {
        await api.postJob(payload)
      }
      if (ctx.refreshData) ctx.refreshData()
      setDone(isDraft ? 'Saved as draft in database.' : 'Job published to 7CodeArena & live for all candidates!')
    } catch (err) {
      if (!getAuthToken() && ctx.setJobs) {
        const localJob = {
          id: Date.now(),
          ...payload,
          match: 91,
          why: `Newly posted role matching ${(payload.skills || []).slice(0, 2).join(' & ') || 'your profile'}`,
          apps: 0
        }
        ctx.setJobs(prev => [localJob, ...prev])
        setDone(isDraft ? 'Saved as draft locally.' : 'Job published to 7CodeArena & live in the candidate feed!')
      } else {
        setErrorMsg(err.message || 'Sign in with an approved Admin / Recruiter account to publish jobs.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHead title="Create New Job" sub="Aligned with 7CodeArena Job Model · Publish directly to candidate & Battle Arena feeds">
        <Btn onClick={() => navigate(`${basePath}/jobs`)}>Manage All Jobs</Btn>
      </PageHead>

      <ol className="steps" aria-label="Progress">
        {STEPS.map((s, i) => (
          <li key={s} className={i === step ? 'on' : i < step ? 'done' : ''} onClick={() => setStep(i)} style={{ cursor: 'pointer' }}>
            <span>{i < step ? '✓' : i + 1}</span>{s}
          </li>
        ))}
      </ol>

      <Card>
        {step === 0 && (
          <div className="form">
            <Field label="Job Title *">
              <input value={f.title} onChange={set('title')} placeholder="e.g. Software Development Engineer" required />
            </Field>
            <Field label="Company Name *">
              <input value={f.company} onChange={set('company')} placeholder="e.g. 7CodeArena" required />
            </Field>
            <Field label="Job Category">
              <select value={f.category} onChange={set('category')}>
                {JOB_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Department">
              <input value={f.dept} onChange={set('dept')} placeholder="Engineering" />
            </Field>
            <Field label="Company Website">
              <input value={f.companyWebsite} onChange={set('companyWebsite')} placeholder="https://company.com" />
            </Field>
            <Field label="Company Logo URL (optional)">
              <input value={f.companyLogo} onChange={set('companyLogo')} placeholder="https://.../logo.png" />
            </Field>
            <Field label="Company Description" wide>
              <textarea rows="2" value={f.companyDescription} onChange={set('companyDescription')} placeholder="Short overview of company mission & engineering culture..." />
            </Field>
            <Field label="Role Description *" wide>
              <textarea rows="3" value={f.description} onChange={set('description')} placeholder="Describe role impact, tech stack, and day-to-day responsibilities..." />
            </Field>
            <Field label="Responsibilities (one per line)" wide>
              <textarea rows="3" value={f.responsibilitiesText} onChange={set('responsibilitiesText')} placeholder="Design scalable React interfaces&#10;Build RESTful Node.js microservices" />
            </Field>
            <Field label="Requirements (one per line)" wide>
              <textarea rows="3" value={f.requirementsText} onChange={set('requirementsText')} placeholder="Strong DSA & problem solving skills&#10;Experience with MongoDB & Express" />
            </Field>
            <div className="wide">
              <p className="lbl">Required Technical Skills</p>
              <Chips items={[...new Set([...SKILLS, ...f.skills])]} value={f.skills} onChange={(skills) => setF((p) => ({ ...p, skills }))} />
              <div className="row" style={{ gap: 8, marginTop: 10 }}>
                <input
                  value={customSkill}
                  onChange={(e) => setCustomSkill(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCustomSkill())}
                  placeholder="Add custom skill (e.g. GraphQL, Redis)"
                  style={{ maxWidth: 280 }}
                />
                <Btn type="button" v="sm" onClick={addCustomSkill}>+ Add Skill</Btn>
              </div>
            </div>
            <div className="wide">
              <p className="lbl">Perks & Benefits</p>
              <Chips items={PERKS} value={f.perks} onChange={(perks) => setF((p) => ({ ...p, perks }))} />
            </div>
            <div className="wide">
              <p className="lbl">Job Tags</p>
              <Chips items={TAGS} value={f.tags} onChange={(tags) => setF((p) => ({ ...p, tags }))} />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="form">
            <Field label="Minimum CGPA (0 - 10)">
              <input type="number" step="0.1" min="0" max="10" value={f.minimumCGPA} onChange={set('minimumCGPA')} />
            </Field>
            <Field label="Maximum Backlogs">
              <input value={f.backlogs} onChange={set('backlogs')} />
            </Field>
            <Field label="Experience Level">
              <select value={f.experienceLevel} onChange={set('experienceLevel')}>
                {EXPERIENCE_LEVELS.map((lv) => <option key={lv} value={lv}>{lv}</option>)}
              </select>
            </Field>
            <Field label="Min Battle Arena Level (0 = Open to all)">
              <input type="number" min="0" value={f.minimumBattleArenaLevel} onChange={set('minimumBattleArenaLevel')} />
            </Field>
            <Field label="Minimum Age">
              <input type="number" min="16" max="80" value={f.minimumAge} onChange={set('minimumAge')} />
            </Field>
            <Field label="Maximum Age">
              <input type="number" min="18" max="100" value={f.maximumAge} onChange={set('maximumAge')} />
            </Field>
            <div className="wide">
              <p className="lbl">Eligible Courses</p>
              <Chips items={COURSES} value={f.eligibleCourses} onChange={(eligibleCourses) => setF((p) => ({ ...p, eligibleCourses }))} />
            </div>
            <div className="wide">
              <p className="lbl">Eligible Branches</p>
              <Chips items={BRANCHES} value={f.eligibleBranches} onChange={(eligibleBranches) => setF((p) => ({ ...p, eligibleBranches }))} />
            </div>
            <div className="wide">
              <p className="lbl">Eligible Graduation Batches</p>
              <Chips
                items={BATCH_YEARS.map(String)}
                value={f.eligibleBatches}
                onChange={(eligibleBatches) => setF((p) => ({ ...p, eligibleBatches }))}
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="form">
            <div className="wide">
              <p className="lbl">Employment Type</p>
              <Chips
                single
                items={EMPLOYMENT_TYPES}
                value={[f.employmentType]}
                onChange={([val]) => setF((p) => ({ ...p, employmentType: val }))}
              />
            </div>
            <div className="wide">
              <p className="lbl">Work Mode</p>
              <Chips
                single
                items={WORK_MODES}
                value={[f.workMode]}
                onChange={([val]) => setF((p) => ({ ...p, workMode: val }))}
              />
            </div>
            <Field label="Location *">
              <input value={f.location} onChange={set('location')} placeholder="Bengaluru / Patna / Remote" />
            </Field>
            <Field label="Number of Openings">
              <input type="number" min="1" value={f.openings} onChange={set('openings')} />
            </Field>
            <Field label="Salary Min (Annual INR or Monthly Stipend)">
              <input type="number" min="0" value={f.salaryMin} onChange={set('salaryMin')} />
            </Field>
            <Field label="Salary Max">
              <input type="number" min="0" value={f.salaryMax} onChange={set('salaryMax')} />
            </Field>
            <Field label="Currency">
              <select value={f.salaryCurrency} onChange={set('salaryCurrency')}>
                {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Display Pay Badge (e.g. ₹6–10 LPA)">
              <input value={f.salaryLabel} onChange={set('salaryLabel')} placeholder="₹6–10 LPA or ₹25,000/month" />
            </Field>
            {f.employmentType === 'Internship' && (
              <>
                <Field label="Internship Duration">
                  <input type="number" min="0" value={f.internshipDuration} onChange={set('internshipDuration')} />
                </Field>
                <Field label="Duration Unit">
                  <select value={f.internshipDurationUnit} onChange={set('internshipDurationUnit')}>
                    <option value="Months">Months</option>
                    <option value="Weeks">Weeks</option>
                  </select>
                </Field>
              </>
            )}
            <Field label="Working Hours / Day">
              <input type="number" min="1" max="24" value={f.workingHoursPerDay} onChange={set('workingHoursPerDay')} />
            </Field>
            <Field label="Working Days / Week">
              <input type="number" min="1" max="7" value={f.workingDaysPerWeek} onChange={set('workingDaysPerWeek')} />
            </Field>
            <Field label="Expiry Duration (Auto-Calculated in UTC) *">
              <select
                value={f.expiryDurationDays}
                onChange={(e) => {
                  const days = Number(e.target.value) || 30
                  const calcDate = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
                  setF((prev) => ({
                    ...prev,
                    expiryDurationDays: days,
                    applicationDeadline: calcDate
                  }))
                }}
              >
                <option value={15}>15 Days</option>
                <option value={30}>30 Days (Default)</option>
                <option value={45}>45 Days</option>
                <option value={60}>60 Days</option>
              </select>
              <small className="muted">
                Estimated expiry: {new Date(Date.now() + (Number(f.expiryDurationDays) || 30) * 86400000).toUTCString().slice(0, 16)}
              </small>
            </Field>
            <Field label="Publication Status">
              <select
                value={f.publishStatus}
                onChange={(e) => {
                  const st = e.target.value
                  setF((prev) => ({ ...prev, publishStatus: st, isActive: st === 'Active' }))
                }}
              >
                <option value="Active">Publish Now (ACTIVE)</option>
                <option value="Pending">Submit for Admin Review (PENDING)</option>
                <option value="Paused">Create Paused (PAUSED)</option>
                <option value="Draft">Save as Draft (DRAFT)</option>
              </select>
            </Field>
            <Field label="Calculated Expiry Date (UTC)">
              <input type="date" value={f.applicationDeadline} readOnly />
            </Field>
            <Field label="External Apply URL (if external)">
              <input value={f.applyLink} onChange={set('applyLink')} disabled={!f.externalApplication} placeholder="https://careers.company.com/apply" />
            </Field>
            <div className="wide row wrap" style={{ gap: 18, paddingTop: 6 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={f.externalApplication} onChange={set('externalApplication')} /> External Application Link
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={f.featured} onChange={set('featured')} /> Mark as Featured Job
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={f.verified} onChange={set('verified')} /> Verified 7CodeArena Employer
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <input type="checkbox" checked={f.isActive} onChange={set('isActive')} /> Immediately Active
              </label>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="preview">
            <div className="row between wrap" style={{ gap: 8 }}>
              <div>
                <h2 style={{ margin: 0 }}>{f.title}</h2>
                <p className="muted" style={{ marginTop: 4 }}>
                  {f.company} · {f.category} · {f.location} · {f.openings} openings
                </p>
              </div>
              <div className="row" style={{ gap: 6 }}>
                {f.verified && <Badge tone="ok">✓ Verified</Badge>}
                {f.featured && <Badge tone="warn">★ Featured</Badge>}
                <Badge tone="info">{f.employmentType}</Badge>
                <Badge>{f.workMode}</Badge>
              </div>
            </div>

            <div className="row wrap" style={{ gap: 8 }}>
              <Badge tone="ok">{f.salaryLabel || `${f.salaryCurrency} ${f.salaryMin} - ${f.salaryMax}`}</Badge>
              <Badge tone="info">Min CGPA {f.minimumCGPA}</Badge>
              <Badge>Exp: {f.experienceLevel}</Badge>
              {Number(f.minimumBattleArenaLevel) > 0 && (
                <Badge tone="warn">Battle Arena Lv.{f.minimumBattleArenaLevel}+</Badge>
              )}
              <Badge tone="info">Expires in {f.expiryDurationDays} days ({f.applicationDeadline})</Badge>
              <Badge tone={f.publishStatus === 'Active' ? 'ok' : 'warn'}>{f.publishStatus}</Badge>
            </div>

            <p style={{ marginTop: 8 }}>{f.description || 'No description added yet.'}</p>

            {f.skills.length > 0 && (
              <div className="row wrap" style={{ gap: 6 }}>
                {f.skills.map(s => <span key={s} className="chip on">{s}</span>)}
              </div>
            )}

            <p className="muted" style={{ fontSize: 12.5 }}>
              Courses: {f.eligibleCourses.join(', ') || 'Any'} · Branches: {f.eligibleBranches.join(', ') || 'All'} · Batches: {f.eligibleBatches.join(', ') || 'All'}
            </p>

            {done && <p className="toast" role="status">{done}</p>}
          </div>
        )}
      </Card>

      {errorMsg && <p className="rc-badge bad" role="alert" style={{ padding: '10px 14px', borderRadius: 8, marginBottom: 12 }}>{errorMsg}</p>}

      <div className="row end">
        <Btn onClick={() => handlePublish(true)} disabled={step < 3 || submitting}>Save as Draft</Btn>
        {step > 0 && <Btn onClick={() => setStep(step - 1)}>Back</Btn>}
        {step < 3 ? (
          <Btn v="primary" onClick={() => setStep(step + 1)}>Continue</Btn>
        ) : (
          <Btn v="primary" disabled={submitting} onClick={() => handlePublish(false)}>
            {submitting ? 'Publishing...' : 'Publish Job'}
          </Btn>
        )}
      </div>
    </>
  )
}
