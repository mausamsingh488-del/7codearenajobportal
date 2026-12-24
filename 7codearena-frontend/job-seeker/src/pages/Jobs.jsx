import { useState, useEffect, useMemo, useRef } from 'react'
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom'
import { Card, PageHead, Btn, Status, Modal, Field, Empty } from '../components/UI.jsx'
import JobDetailPanel from '../components/seeker/JobDetailPanel.jsx'
import { api, getAuthToken } from '../utils/api.js'
import { BREAKPOINTS, getFindJobsMode, useViewportWidth } from '../utils/breakpoints.js'
import { useScrollLock } from '../utils/scrollLock.js'

function slugifyCompany(name = '') {
  return String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

// Helper to calculate normalized annual salary number in INR for consistent comparisons
function getSalaryNumber(j) {
  if (typeof j.salaryMax === 'number' && j.salaryMax > 0) return j.salaryMax
  if (typeof j.salaryMin === 'number' && j.salaryMin > 0) return j.salaryMin
  if (typeof j.stipendAmount === 'number' && j.stipendAmount > 0) return j.stipendAmount * 12

  const p = (j.pay || '').toLowerCase()
  if (p.includes('lpa')) {
    const match = p.match(/(\d+(?:\.\d+)?)/g)
    if (match) return Math.max(...match.map(Number)) * 100000
  }
  if (p.includes('/month') || p.includes('month') || p.includes('/mo')) {
    const match = p.replace(/,/g, '').match(/(\d+)/g)
    if (match) return Math.max(...match.map(Number)) * 12
  }
  return 0
}

function getMonthlyStipendNumber(j) {
  if (typeof j.stipendAmount === 'number' && j.stipendAmount > 0) return j.stipendAmount
  const p = (j.pay || '').toLowerCase()
  if (p.includes('/month') || p.includes('month') || p.includes('/mo')) {
    const match = p.replace(/,/g, '').match(/(\d+)/g)
    if (match) return Math.max(...match.map(Number))
  }
  if (p.includes('lpa')) {
    const match = p.match(/(\d+(?:\.\d+)?)/g)
    if (match) return Math.round((Math.max(...match.map(Number)) * 100000) / 12)
  }
  return 0
}

const DEFAULT_WORK_MODES = ['Remote', 'Hybrid', 'On-site']
const DEFAULT_JOB_TYPES = ['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance']
const DEFAULT_EXPERIENCE_LEVELS = ['Fresher/Entry', '1-3 years', '3-5 years', '5+ years']
const DEFAULT_CATEGORIES = [
  'Engineering',
  'Design',
  'Product',
  'Marketing',
  'Sales',
  'Data',
  'Software Development',
  'Web Development',
  'AI & ML',
  'DevOps & Cloud',
  'QA & Testing'
]
const DEFAULT_POPULAR_CITIES = [
  'Bengaluru',
  'Hyderabad',
  'Pune',
  'Mumbai',
  'Delhi NCR',
  'Kolkata',
  'Chennai',
  'Noida',
  'Gurgaon',
  'Remote'
]
const DEFAULT_POPULAR_SKILLS = [
  'React',
  'Node.js',
  'JavaScript',
  'TypeScript',
  'Python',
  'Java',
  'SQL',
  'MongoDB',
  'AWS',
  'Docker'
]
const DEFAULT_EDUCATION_OPTIONS = [
  'B.Tech / B.E.',
  'BCA',
  'MCA',
  'B.Sc',
  'M.Sc',
  'MBA',
  'Any Graduate'
]
const DEFAULT_COMPANY_TYPES = ['Startup', 'MNC', 'Medium Company', 'Large Company']
const DEFAULT_INDUSTRIES = [
  'Product / SaaS',
  'FinTech',
  'EdTech',
  'E-Commerce',
  'IT Services',
  'DeepTech / AI'
]

function resolveFilterOptions(metaValues, derivedFromJobs, staticDefaults) {
  if (Array.isArray(metaValues) && metaValues.length > 0) {
    return metaValues
  }
  const combined = [...staticDefaults]
  for (const val of derivedFromJobs || []) {
    if (val && !combined.some((item) => String(item).toLowerCase() === String(val).toLowerCase())) {
      combined.push(val)
    }
  }
  return combined
}

function normalizeClientFilterToken(val = '') {
  return String(val || '')
    .toLowerCase()
    .replace(/[–—]/g, '-')
    .replace(/\byears\b/g, 'yrs')
    .replace(/\byear\b/g, 'yr')
    .replace(/on-site/g, 'onsite')
    .trim()
}

// Default filter state
const initialFilters = {
  keyword: '',
  location: '',
  categories: [],
  workModes: [],
  jobTypes: [],
  experienceLevels: [],
  salaryPeriod: 'Yearly', // 'Yearly' | 'Monthly'
  salaryMin: 0,
  salaryMax: 4000000,
  salaryPresets: [],
  internshipStipendMin: 0,
  educationQualifications: [],
  minCgpa: 0,
  backlogsAccepted: 'any',
  skills: [],
  datePosted: 'Any Time',
  internshipDuration: [],
  internshipStartDate: 'any',
  workFromHome: false,
  partTimeInternship: false,
  paidOnly: false,
  unpaidOnly: false,
  ppoAvailable: false,
  certificateProvided: false,
  earlyApplicant: false,
  fastResponse: false,
  companyName: '',
  industries: [],
  companyTypes: [],
  verifiedOnly: false,
  directEmployerOnly: false,
  easyApplyOnly: false,
  immediateJoiningOnly: false,
  walkinOnly: false,
  relocationOnly: false,
  visaOnly: false,
  activeOnly: true
}

// ============================================================================
// ENHANCED JOB DETAILS MODAL
// ============================================================================
export function JobModal({ job, onClose, initialStep = 0 }) {
  const { apps, apply, saved, toggleSave, profile } = useOutletContext()
  const [step, setStep] = useState(initialStep), [id, setId] = useState(''), [ans, setAns] = useState('')
  const [resumes, setResumes] = useState([])
  const [selectedResume, setSelectedResume] = useState('')
  const [resumeFile, setResumeFile] = useState(null)
  const [currentPhotoFile, setCurrentPhotoFile] = useState(null)
  const [eligibilityCode, setEligibilityCode] = useState('')
  const [codeCheckStatus, setCodeCheckStatus] = useState(null)
  const [extraProfile, setExtraProfile] = useState({
    phone: '',
    dateOfBirth: '',
    currentLocation: '',
    aadhaarNumber: '',
    isAppearingStudent: 'no',
    college: '',
    course: '',
    branch: '',
    graduationYear: '2026',
    cgpa: '',
    github: '',
    linkedin: '',
    portfolio: '',
    instagramUsername: '',
    socialLinkedin: '',
    joinedWhatsappChannel: false
  })
  const [serverCheckedApplied, setServerCheckedApplied] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [applyError, setApplyError] = useState('')
  const [toastMsg, setToastMsg] = useState('')
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('Suspicious / Scam listing')
  const [reportDetails, setReportDetails] = useState('')
  const done = serverCheckedApplied || apps.some((a) => a.jobId === job.id)
  const isSaved = saved.includes(job.id)

  useEffect(() => {
    if (!profile) return
    setExtraProfile(prev => ({
      ...prev,
      phone: prev.phone || profile.phone || profile.mobile || '',
      currentLocation: prev.currentLocation || profile.city || '',
      college: prev.college || profile.education?.college || '',
      course: prev.course || profile.education?.degree || '',
      branch: prev.branch || profile.education?.branch || '',
      graduationYear: prev.graduationYear || String(profile.education?.gradYear || '2026'),
      cgpa: prev.cgpa || String(profile.education?.cgpa || ''),
      github: prev.github || profile.links?.github || '',
      linkedin: prev.linkedin || profile.links?.linkedin || '',
      portfolio: prev.portfolio || profile.links?.portfolio || ''
    }))
  }, [profile])

  useEffect(() => {
    let active = true
    api.getResumes().then(data => {
      if (active && Array.isArray(data) && data.length) {
        setResumes(data)
        const def = data.find(r => r.isDefault) || data[0]
        if (def && def.name) setSelectedResume(def.name)
      }
    }).catch(err => {
      console.warn('Could not load resumes from DB:', err)
    })

    if (getAuthToken()) {
      api.checkJobApplication(job.id).then(res => {
        if (active && res?.applied) setServerCheckedApplied(true)
      }).catch(() => {})
    }
    return () => { active = false }
  }, [job.id])

  const showToast = (msg) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 2600)
  }

  const handleShare = () => {
    const url = window.location.origin + '/?job=' + job.id
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url)
      showToast('Link copied to clipboard!')
    } else {
      showToast('Job ID #' + job.id + ' ready to share')
    }
  }

  const handleReportSubmit = async (e) => {
    e.preventDefault()
    try {
      await api.reportJob({
        jobId: job.id,
        jobTitle: job.title,
        company: job.company,
        reason: reportReason,
        details: reportDetails
      })
      setReportOpen(false)
      setReportDetails('')
      showToast('Job reported to 7CodeArena Trust & Safety team.')
    } catch (err) {
      showToast('Could not submit report: ' + err.message)
    }
  }

  return (
    <Modal title={job.title} onClose={onClose}>
      {toastMsg && <div className="job-toast-pill">{toastMsg}</div>}

      {step === 0 && (
        <div className="stack" style={{ gap: 18 }}>
          {/* Header Card */}
          <div className="modal-job-header">
            <div className="modal-company-logo">
              {job.company ? job.company.charAt(0).toUpperCase() : '7'}
            </div>
            <div style={{ flex: 1 }}>
              <div className="row wrap items-center" style={{ gap: 8, marginBottom: 4 }}>
                <h3 style={{ fontSize: 18, margin: 0, fontWeight: 700 }}>{job.title}</h3>
                {job.verified && (
                  <span className="verified-badge-inline" title="7CodeArena Verified Employer">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" />
                    </svg>
                    Verified
                  </span>
                )}
                {job.match && (
                  <span className="match-pill-mini">
                    {job.match}% Match
                  </span>
                )}
              </div>
              <p className="muted" style={{ fontSize: 13 }}>
                <strong>{job.company}</strong> · {job.loc} {job.state ? `, ${job.state}` : ''} · {job.mode}
              </p>
            </div>
          </div>

          {/* Key Meta Badges */}
          <div className="job-meta-grid">
            <div className="meta-item">
              <span className="meta-label">Salary / Stipend</span>
              <span className="meta-val highlight">{job.pay || 'Best in Industry'}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Job Type</span>
              <span className="meta-val">{job.type || 'Full-time'}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Experience</span>
              <span className="meta-val">{job.exp || job.expLevel || 'Fresher'}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Deadline</span>
              <span className="meta-val">{job.deadline || '30 Dec 2026'}</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Openings</span>
              <span className="meta-val">{job.openings || 1} Vacancy</span>
            </div>
            <div className="meta-item">
              <span className="meta-label">Applicants</span>
              <span className="meta-val">{job.apps || 0} applied</span>
            </div>
          </div>

          {/* Quick Perks Row */}
          <div className="row wrap" style={{ gap: 8 }}>
            {job.easyApply && <span className="pill-perk easy">⚡ Easy Apply</span>}
            {job.ppo && <span className="pill-perk ppo">🎓 PPO Available</span>}
            {job.certificate && <span className="pill-perk cert">📜 Certificate Provided</span>}
            {job.immediate && <span className="pill-perk imm">🚀 Immediate Joining</span>}
            {job.fastResponse && <span className="pill-perk fast">⏱ Fast Response</span>}
            {Number(job.minimumBattleArenaLevel) > 0 && (
              <span className="pill-perk easy">⚔ Min Battle Arena Lv.{job.minimumBattleArenaLevel}</span>
            )}
          </div>

          {/* Role Description */}
          <div>
            <h4 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 6px 0', color: '#1e293b' }}>About the Role</h4>
            <p style={{ fontSize: 13.5, lineHeight: 1.6, color: '#475569' }}>
              {job.description || job.desc || 'Join our team to design, build, and deploy high-performance applications with modern engineering standards.'}
            </p>
          </div>

          {Array.isArray(job.responsibilities) && job.responsibilities.length > 0 && (
            <div>
              <h4 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 6px 0', color: '#1e293b' }}>Responsibilities</h4>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: '#475569' }}>
                {job.responsibilities.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          )}

          {Array.isArray(job.requirements) && job.requirements.length > 0 && (
            <div>
              <h4 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 6px 0', color: '#1e293b' }}>Requirements</h4>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: '#475569' }}>
                {job.requirements.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          )}

          {/* Required Skills */}
          <div>
            <h4 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 8px 0', color: '#1e293b' }}>Key Skills Required</h4>
            <div className="row wrap" style={{ gap: 6 }}>
              {(job.skills || []).map((s) => (
                <span className="chip" key={s} style={{ background: '#f1f5f9', fontWeight: 600 }}>
                  {s}
                </span>
              ))}
            </div>
          </div>

          {/* Eligibility & Criteria */}
          <div>
            <h4 style={{ fontSize: 14, fontWeight: 700, margin: '0 0 6px 0', color: '#1e293b' }}>Eligibility & Academic Criteria</h4>
            <p style={{ fontSize: 13, color: '#334155' }}>
              {job.elig || `Minimum CGPA ${job.cgpa || '7.0'} · Backlogs: ${job.backlogs || '0'} max`}
            </p>
          </div>

          {/* Safe Hiring Policy Notice */}
          <div className="info-callout">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <span style={{ fontSize: 12 }}>
              7CodeArena verifies all employers. Never make payments to recruiters. Official communications occur only inside your 7CodeArena Messages dashboard.
            </span>
          </div>

          {/* Action Buttons */}
          <div className="row between items-center modal-actions-footer">
            <div className="row" style={{ gap: 8 }}>
              <Btn v="sm" onClick={handleShare}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: 4 }}>
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
                  <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
                </svg>
                Share
              </Btn>
              <Btn v="sm" onClick={async () => {
                try {
                  await toggleSave(job.id)
                } catch (err) {
                  showToast(err.message || 'Sign in to save jobs.')
                }
              }} aria-pressed={isSaved}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill={isSaved ? '#3A0F34' : 'none'} stroke="currentColor" strokeWidth="2" style={{ marginRight: 4 }}>
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                </svg>
                {isSaved ? 'Saved' : 'Save'}
              </Btn>
              <Btn v="sm danger" onClick={() => setReportOpen(!reportOpen)}>
                Report Job
              </Btn>
            </div>

            <Btn
              v="primary"
              disabled={done || (job.effectiveStatus || job.status || 'Active') !== 'Active'}
              onClick={() => setStep(1)}
              style={{ minWidth: 140 }}
            >
              {done
                ? '✓ Already Applied'
                : (job.effectiveStatus || job.status) === 'Expired'
                  ? 'Job Expired'
                  : (job.effectiveStatus || job.status || 'Active') !== 'Active'
                    ? `Position ${job.effectiveStatus || job.status}`
                    : 'Apply Now →'}
            </Btn>
          </div>

          {reportOpen && (
            <form onSubmit={handleReportSubmit} style={{ padding: 12, borderRadius: 10, background: '#FEF3F2', border: '1px solid #FECDCA', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <strong style={{ fontSize: 13, color: '#B42318' }}>Report Suspicious or Misleading Job</strong>
              <Field label="Reason">
                <select value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
                  <option value="Suspicious / Scam listing">Suspicious / Scam listing</option>
                  <option value="Asking for registration fees or money">Asking for registration fees or money</option>
                  <option value="Misleading salary or job description">Misleading salary or job description</option>
                  <option value="Expired or duplicate posting">Expired or duplicate posting</option>
                </select>
              </Field>
              <Field label="Additional details (optional)">
                <textarea rows="2" value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} placeholder="Describe what seemed inaccurate..." />
              </Field>
              <div className="row end" style={{ gap: 8 }}>
                <Btn v="sm" type="button" onClick={() => setReportOpen(false)}>Cancel</Btn>
                <Btn v="sm danger" type="submit">Submit Report</Btn>
              </div>
            </form>
          )}
        </div>
      )}

      {step === 1 && (
        <div className="stack" style={{ gap: 14 }}>
          <h3 style={{ fontSize: 16 }}>Step 1: Confirm Profile & Resume</h3>
          <Field label="Applicant">
            <input
              type="text"
              readOnly
              value={profile?.name ? `${profile.name}${profile?.email ? ` (${profile.email})` : ''}` : 'Signed-in Candidate'}
              style={{ background: '#f8fafc', color: '#475569' }}
            />
          </Field>
          <Field label="Select Resume (Fetched from your profile)">
            <select value={selectedResume} onChange={(e) => setSelectedResume(e.target.value)}>
              {resumes.length > 0 ? (
                resumes.map(r => (
                  <option key={r.id || r.name} value={r.name}>
                    {r.name} ({r.size || 'PDF'}{r.isDefault ? ' · Master' : ''})
                  </option>
                ))
              ) : (
                <option value={profile?.name ? `${profile.name.replace(/\s+/g, '_')}_Resume.pdf` : 'Master_Resume.pdf'}>
                  {profile?.name ? `${profile.name.replace(/\s+/g, '_')}_Resume.pdf` : 'Master_Resume.pdf'} (Database Master Resume)
                </option>
              )}
            </select>
          </Field>
          <Field label="Or Upload Resume File (PDF / DOC / DOCX, optional)">
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt"
              onChange={(e) => setResumeFile(e.target.files?.[0] || null)}
            />
          </Field>
          <Field label="Upload Current Photo (JPG / PNG / WEBP, max 2 MB, optional)">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => setCurrentPhotoFile(e.target.files?.[0] || null)}
            />
          </Field>
          <Field label="7CodeArena Eligibility Code (Optional — bypasses Arena Level)">
            <div className="row" style={{ gap: 8 }}>
              <input
                type="text"
                value={eligibilityCode}
                onChange={(e) => {
                  setEligibilityCode(e.target.value.toUpperCase())
                  setCodeCheckStatus(null)
                }}
                placeholder="e.g. A1B2C3D4E5F6"
              />
              <Btn
                type="button"
                v="sm"
                onClick={async () => {
                  if (!eligibilityCode.trim()) return
                  try {
                    const res = await api.verifyEligibilityCode(job.id, eligibilityCode.trim())
                    setCodeCheckStatus(res)
                  } catch (err) {
                    setCodeCheckStatus({ valid: false, message: err.message || 'Verification failed' })
                  }
                }}
              >
                Verify
              </Btn>
            </div>
            {codeCheckStatus && (
              <span style={{ fontSize: 12, color: codeCheckStatus.valid ? '#067647' : '#B42318', marginTop: 4, display: 'block' }}>
                {codeCheckStatus.message}
              </span>
            )}
          </Field>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
            <Field label="Phone">
              <input value={extraProfile.phone} onChange={(e) => setExtraProfile({ ...extraProfile, phone: e.target.value })} placeholder="+91 ..." />
            </Field>
            <Field label="Current Location">
              <input value={extraProfile.currentLocation} onChange={(e) => setExtraProfile({ ...extraProfile, currentLocation: e.target.value })} placeholder="Patna / Bengaluru" />
            </Field>
            <Field label="Date of Birth">
              <input type="date" value={extraProfile.dateOfBirth} onChange={(e) => setExtraProfile({ ...extraProfile, dateOfBirth: e.target.value })} />
            </Field>
            <Field label="Aadhaar Number (12 digits)">
              <input
                maxLength={12}
                value={extraProfile.aadhaarNumber}
                onChange={(e) => setExtraProfile({ ...extraProfile, aadhaarNumber: e.target.value.replace(/\D/g, '').slice(0, 12) })}
                placeholder="123456789012"
              />
            </Field>
            <Field label="Appearing Student?">
              <select value={extraProfile.isAppearingStudent} onChange={(e) => setExtraProfile({ ...extraProfile, isAppearingStudent: e.target.value })}>
                <option value="no">No (Graduated / Working)</option>
                <option value="yes">Yes (Currently Studying)</option>
              </select>
            </Field>
            <Field label="College / University">
              <input value={extraProfile.college} onChange={(e) => setExtraProfile({ ...extraProfile, college: e.target.value })} placeholder="IIT / NIT / University" />
            </Field>
            <Field label="Course">
              <input value={extraProfile.course} onChange={(e) => setExtraProfile({ ...extraProfile, course: e.target.value })} placeholder="B.Tech / BCA / MCA" />
            </Field>
            <Field label="Branch">
              <input value={extraProfile.branch} onChange={(e) => setExtraProfile({ ...extraProfile, branch: e.target.value })} placeholder="Computer Science" />
            </Field>
            <Field label="Graduation Year">
              <input type="number" min="2000" max="2100" value={extraProfile.graduationYear} onChange={(e) => setExtraProfile({ ...extraProfile, graduationYear: e.target.value })} placeholder="2026" />
            </Field>
            <Field label="CGPA (0 - 10)">
              <input type="number" step="0.1" min="0" max="10" value={extraProfile.cgpa} onChange={(e) => setExtraProfile({ ...extraProfile, cgpa: e.target.value })} placeholder="8.4" />
            </Field>
            <Field label="GitHub URL">
              <input value={extraProfile.github} onChange={(e) => setExtraProfile({ ...extraProfile, github: e.target.value })} placeholder="https://github.com/..." />
            </Field>
            <Field label="LinkedIn URL">
              <input value={extraProfile.linkedin} onChange={(e) => setExtraProfile({ ...extraProfile, linkedin: e.target.value })} placeholder="https://linkedin.com/in/..." />
            </Field>
            <Field label="Portfolio URL">
              <input value={extraProfile.portfolio} onChange={(e) => setExtraProfile({ ...extraProfile, portfolio: e.target.value })} placeholder="https://yourportfolio.dev" />
            </Field>
            <Field label="Instagram Username (7CodeArena)">
              <input value={extraProfile.instagramUsername} onChange={(e) => setExtraProfile({ ...extraProfile, instagramUsername: e.target.value })} placeholder="@username" />
            </Field>
            <Field label="Social LinkedIn Verification">
              <input value={extraProfile.socialLinkedin} onChange={(e) => setExtraProfile({ ...extraProfile, socialLinkedin: e.target.value })} placeholder="LinkedIn handle or URL" />
            </Field>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: '#334155' }}>
            <input
              type="checkbox"
              checked={extraProfile.joinedWhatsappChannel}
              onChange={(e) => setExtraProfile({ ...extraProfile, joinedWhatsappChannel: e.target.checked })}
            />
            I have joined the official 7CodeArena WhatsApp Channel for placement updates
          </label>
          <Field label="Why are you a good fit for this role?" wide>
            <textarea
              rows="4"
              value={ans}
              onChange={(e) => setAns(e.target.value)}
              placeholder="Highlight relevant projects, technologies (e.g. React, Node.js), and what excites you about this company..."
            />
          </Field>
          <div className="row end" style={{ gap: 8, marginTop: 10 }}>
            <Btn onClick={() => setStep(0)}>Back</Btn>
            <Btn v="primary" onClick={() => setStep(2)}>Review Application</Btn>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="stack" style={{ gap: 14 }}>
          <h3 style={{ fontSize: 16 }}>Step 2: Review Your Application</h3>
          <div className="review-box">
            <p><strong>Applying for:</strong> {job.title} at {job.company}</p>
            <p><strong>Applicant Name:</strong> {profile?.name || extraProfile.fullName || 'Candidate'}</p>
            <p><strong>Applicant Email:</strong> {profile?.email || extraProfile.email || 'Account email'}</p>
            <p><strong>Applicant Phone:</strong> {extraProfile.phone || profile?.phone || profile?.mobile || 'Not provided'}</p>
            <p><strong>Selected Resume:</strong> {resumeFile?.name || selectedResume || 'Master_Resume.pdf'}</p>
            {currentPhotoFile && <p><strong>Current Photo:</strong> {currentPhotoFile.name}</p>}
            <p><strong>Cover Note:</strong> {ans || 'No note added (standard profile summary attached)'}</p>
          </div>
          {applyError && (
            <div className="rc-badge bad" role="alert" style={{ padding: '8px 12px' }}>
              {applyError}
            </div>
          )}
          <div className="row end" style={{ gap: 8, marginTop: 10 }}>
            <Btn disabled={submitting} onClick={() => setStep(1)}>Edit</Btn>
            <Btn
              v="primary"
              disabled={submitting}
              onClick={async () => {
                setApplyError('')
                setSubmitting(true)
                try {
                  const newId = await apply(job, {
                    resume: selectedResume,
                    resumeFile,
                    currentPhotoFile,
                    eligibilityCode: eligibilityCode.trim() || undefined,
                    ...extraProfile,
                    answer: ans
                  })
                  setId(newId)
                  setStep(3)
                } catch (err) {
                  setApplyError(err.message || 'Could not submit application. Please check your login and job status.')
                } finally {
                  setSubmitting(false)
                }
              }}
            >
              {submitting ? 'Submitting...' : 'Confirm & Submit Application'}
            </Btn>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="stack" style={{ gap: 16, textAlign: 'center', padding: '16px 0' }}>
          <div style={{ width: 56, height: 56, background: '#dcfce7', color: '#16a34a', borderRadius: '50%', display: 'grid', placeItems: 'center', margin: '0 auto', fontSize: 28, fontWeight: 'bold' }}>
            ✓
          </div>
          <h3 style={{ fontSize: 18, margin: 0 }}>Application Successfully Submitted!</h3>
          <p className="toast" role="status" style={{ display: 'inline-block', margin: '0 auto' }}>
            Application ID: <strong>{id}</strong>
          </p>
          <p className="muted" style={{ fontSize: 13, maxWidth: 440, margin: '0 auto' }}>
            The talent acquisition team at <strong>{job.company}</strong> has received your profile. You can monitor stage transitions and schedule assessments in My Applications.
          </p>
          <div className="row center" style={{ marginTop: 8 }}>
            <Btn v="primary" onClick={onClose} style={{ minWidth: 120 }}>Done</Btn>
          </div>
        </div>
      )}
    </Modal>
  )
}

// ============================================================================
// COMPACT SPLIT-VIEW JOB LIST CARD
// ============================================================================
export function JobCard({
  j,
  openDetails,
  showToast,
  isSelected = false,
  onKeyDown,
  cardIndex = 0
}) {
  const { saved = [], toggleSave, apps = [] } = useOutletContext()
  const isApplied = apps.some((a) => String(a.jobId) === String(j.id))
  const isSaved = saved.some((sid) => String(sid) === String(j.id))

  const handleSaveToggle = async (e) => {
    e.stopPropagation()
    try {
      await toggleSave(j.id)
      showToast(isSaved ? 'Job removed from bookmarks' : 'Job saved to bookmarks!')
    } catch (err) {
      showToast(err.message || 'Sign in to bookmark jobs!')
    }
  }

  // Company logo monogram background colors aligned with 7CodeArena palette
  const colors = ['#3A0F34', '#0B557A', '#4F1647', '#067647', '#B54708', '#344054']
  const colorIndex = (j.company || '').split('').reduce((acc, c) => acc + c.charCodeAt(0), 0) % colors.length
  const logoBg = colors[colorIndex]
  const companySlug = j.companySlug || slugifyCompany(j.company)
  const logoUrl = j.companyLogoUrl || j.logoUrl || ''

  return (
    <article
      className={`enhanced-job-card compact-split-card ${isSelected ? 'is-selected' : ''}`}
      role="option"
      aria-selected={isSelected}
      tabIndex={0}
      data-job-id={j.id || j._id || cardIndex}
      data-job-idx={cardIndex}
      onClick={() => openDetails(j)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          openDetails(j)
          return
        }
        if (onKeyDown) onKeyDown(e, cardIndex)
      }}
    >
      {/* Top row: Logo, Title, Company, Save icon */}
      <div className="card-top-row">
        <div className="company-logo-avatar compact-avatar" style={{ backgroundColor: logoUrl ? '#FFFFFF' : logoBg }}>
          {logoUrl ? (
            <img src={logoUrl} alt={`${j.company || 'Company'} logo`} className="company-logo-img" />
          ) : (
            (j.company || '7').slice(0, 2).toUpperCase()
          )}
        </div>

        <div className="card-header-info">
          <div className="title-row">
            <h3 className="job-title-text" title={j.title}>{j.title}</h3>
            {isApplied && <span className="applied-chip-mini">Applied ✓</span>}
          </div>

          <div className="company-sub-row">
            <Link
              to={`/companies/${companySlug}`}
              onClick={(e) => e.stopPropagation()}
              className="company-name-text"
              style={{ color: '#344054', textDecoration: 'underline', textDecorationColor: '#D0D5DD' }}
            >
              {j.company}
            </Link>
            {j.verified && (
              <span className="verified-check" title="Verified Employer">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="#0284c7">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                </svg>
                <span className="verified-text">Verified</span>
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          className={'bookmark-btn ' + (isSaved ? 'saved' : '')}
          onClick={handleSaveToggle}
          title={isSaved ? 'Remove from Saved' : 'Save Job'}
          aria-label={isSaved ? 'Remove Bookmark' : 'Bookmark Job'}
          aria-pressed={isSaved}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill={isSaved ? '#3A0F34' : 'none'} stroke="currentColor" strokeWidth="2">
            <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
          </svg>
        </button>
      </div>

      {/* Compact Meta Specs: Location, Work Mode, Job Type, Salary */}
      <div className="job-specs-row compact-specs-row">
        <span className="spec-item">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          <span>{j.loc || j.location || 'Remote'}</span>
        </span>
        <span className="spec-item mode-tag">
          <span className={'mode-dot ' + (j.mode || '').toLowerCase()} />
          <span>{j.mode || 'Remote'}</span>
        </span>
        <span className="spec-item">
          <span>{j.type || 'Full-time'}</span>
        </span>
        <span className="spec-item salary-spec">
          <strong>{j.pay || 'Best in Industry'}</strong>
        </span>
      </div>

      {/* Bottom meta: 2-3 Skill Chips + Posted Time */}
      <div className="compact-card-bottom">
        <div className="skills-badge-list">
          {(j.skills || []).slice(0, 3).map((s) => (
            <span className="skill-pill" key={s}>{s}</span>
          ))}
        </div>
        <div className="footer-meta-texts">
          {j.easyApply && <span className="badge-chip easy">⚡ Easy Apply</span>}
          <span className="footer-meta-item">{j.posted || 'Active'}</span>
        </div>
      </div>
    </article>
  )
}

// ============================================================================
// MAIN PAGE: FIND JOBS (ADVANCED SEARCH & FILTERING SYSTEM)
// ============================================================================
export function FindJobs() {
  const navigate = useNavigate()
  const { jobs = [], apps = [], saved = [], toggleSave, profile = null } = useOutletContext() || {}

  // Fetch dynamic metadata & filter options directly from the database
  const [filterMeta, setFilterMeta] = useState(null)
  const [loadingMeta, setLoadingMeta] = useState(true)

  useEffect(() => {
    let active = true
    api.getJobFilters().then(data => {
      if (active && data && typeof data === 'object' && !Array.isArray(data)) {
        setFilterMeta(data)
        setLoadingMeta(false)
      } else if (active) {
        setLoadingMeta(false)
      }
    }).catch(err => {
      console.warn('Failed to fetch job filters metadata from DB:', err)
      if (active) setLoadingMeta(false)
    })
    return () => { active = false }
  }, [])

  // Filter lists use backend metadata when available and always fall back to static defaults (never empty on 0 jobs)
  const categoriesList = useMemo(
    () => resolveFilterOptions(filterMeta?.categories, jobs.map(j => j.category || j.dept).filter(Boolean), DEFAULT_CATEGORIES),
    [filterMeta, jobs]
  )

  const workModesList = useMemo(
    () => resolveFilterOptions(filterMeta?.workModes, jobs.map(j => j.mode || j.workMode).filter(Boolean), DEFAULT_WORK_MODES),
    [filterMeta, jobs]
  )

  const jobTypesList = useMemo(
    () => resolveFilterOptions(filterMeta?.jobTypes, jobs.map(j => j.type || j.employmentType).filter(Boolean), DEFAULT_JOB_TYPES),
    [filterMeta, jobs]
  )

  const expLevelsList = useMemo(
    () => resolveFilterOptions(filterMeta?.expLevels, jobs.map(j => j.expLevel || j.exp).filter(Boolean), DEFAULT_EXPERIENCE_LEVELS),
    [filterMeta, jobs]
  )

  const popularSkillsList = useMemo(
    () => resolveFilterOptions(filterMeta?.popularSkills, jobs.flatMap(j => j.skills || []).filter(Boolean), DEFAULT_POPULAR_SKILLS),
    [filterMeta, jobs]
  )

  const popularCitiesList = useMemo(
    () => resolveFilterOptions(filterMeta?.popularCities, jobs.map(j => j.loc || j.location).filter(Boolean), DEFAULT_POPULAR_CITIES),
    [filterMeta, jobs]
  )

  const educationOptionsList = useMemo(
    () => resolveFilterOptions(filterMeta?.educationOptions, jobs.map(j => j.education).filter(Boolean), DEFAULT_EDUCATION_OPTIONS),
    [filterMeta, jobs]
  )

  const companyTypesList = useMemo(
    () => resolveFilterOptions(filterMeta?.companyTypes, jobs.map(j => j.companyType).filter(Boolean), DEFAULT_COMPANY_TYPES),
    [filterMeta, jobs]
  )

  const industriesList = useMemo(
    () => resolveFilterOptions(filterMeta?.industries, jobs.map(j => j.industry).filter(Boolean), DEFAULT_INDUSTRIES),
    [filterMeta, jobs]
  )

  const popularSearchesList = useMemo(() => {
    if (filterMeta?.popularSearches?.length) return filterMeta.popularSearches
    return ['React Developer', 'Remote Internship', 'Data Scientist', 'Full Stack MERN', 'Python', 'Fresher Jobs', 'UI/UX Designer', 'AI & ML']
  }, [filterMeta])

  const salaryPresetsList = useMemo(() => {
    if (filterMeta?.salaryPresets?.length) return filterMeta.salaryPresets
    return ['₹1 LPA–₹3 LPA', '₹3 LPA–₹5 LPA', '₹5 LPA–₹10 LPA', '₹10 LPA+']
  }, [filterMeta])

  const monthlyStipendPresetsList = useMemo(() => {
    if (filterMeta?.monthlyStipendPresets?.length) return filterMeta.monthlyStipendPresets
    return [
      { label: 'Any', val: 0 },
      { label: '₹5,000+', val: 5000 },
      { label: '₹10,000+', val: 10000 },
      { label: '₹15,000+', val: 15000 },
      { label: '₹20,000+', val: 20000 },
      { label: '₹30,000+', val: 30000 }
    ]
  }, [filterMeta])

  const datePostedOptionsList = useMemo(() => {
    if (filterMeta?.datePostedOptions?.length) return filterMeta.datePostedOptions
    return ['Any Time', 'Last 24 Hours', 'Last 3 Days', 'Last 7 Days', 'Last 15 Days', 'Last 30 Days']
  }, [filterMeta])

  const internshipDurationsList = useMemo(() => {
    if (filterMeta?.internshipDurations?.length) return filterMeta.internshipDurations
    return [1, 2, 3, 6, 12]
  }, [filterMeta])

  const sortOptionsList = useMemo(() => {
    if (filterMeta?.sortOptions?.length) return filterMeta.sortOptions
    return [
      { id: 'match', label: 'Most Relevant' },
      { id: 'latest', label: 'Latest Jobs' },
      { id: 'oldest', label: 'Oldest Jobs' },
      { id: 'salary_high', label: 'Salary: High to Low' },
      { id: 'salary_low', label: 'Salary: Low to High' },
      { id: 'popular', label: 'Most Popular' },
      { id: 'least_apps', label: 'Least Applicants' }
    ]
  }, [filterMeta])

  const [searchParams, setSearchParams] = useSearchParams()
  const { jobId: paramJobId } = useParams()

  // Initialize filter state from URL query params for shareable search links
  const [filters, setFilters] = useState(() => {
    const csv = (k) => {
      const val = searchParams.get(k)
      return val ? val.split(',').map((s) => s.trim()).filter(Boolean) : []
    }
    return {
      ...initialFilters,
      keyword: searchParams.get('q') || '',
      location: searchParams.get('location') || '',
      workModes: csv('mode'),
      categories: csv('category'),
      jobTypes: csv('type'),
      experienceLevels: csv('exp'),
      skills: csv('skills'),
      salaryMin: Number(searchParams.get('minSalary')) || 0,
      salaryMax: Number(searchParams.get('maxSalary')) || 4000000,
      datePosted: searchParams.get('posted') || 'Any Time',
      companyName: searchParams.get('company') || '',
      verifiedOnly: searchParams.get('verified') === 'true',
      easyApplyOnly: searchParams.get('easyApply') === 'true',
      ppoAvailable: searchParams.get('ppo') === 'true'
    }
  })
  const [sort, setSort] = useState(() => searchParams.get('sort') || 'match')
  const [viewMode, setViewMode] = useState('grid') // 'grid' | 'compact'
  const [filtersCollapsed, setFiltersCollapsed] = useState(false)
  const [selectedJob, setSelectedJob] = useState(null)
  const [applyModalJob, setApplyModalJob] = useState(null)
  const [detailCache, setDetailCache] = useState({})
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [similarJobs, setSimilarJobs] = useState([])
  const [serverCheckedApplied, setServerCheckedApplied] = useState(false)
  const [expiredNoticeJob, setExpiredNoticeJob] = useState(null)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState('')
  const [serverState, setServerState] = useState({ jobs: null, total: 0, totalPages: 1, loading: false, error: '' })
  const listContainerRef = useRef(null)
  const deepLinkedFetchRef = useRef('')

  const mobileDetailOpen = searchParams.get('detail') === '1'
  const isLoggedIn = Boolean(getAuthToken())

  const updateJobParam = (jobObj, { replace = true, mobileSheet = false } = {}) => {
    const idVal = jobObj ? (jobObj.id ?? jobObj._id) : null
    const next = new URLSearchParams(searchParams)
    if (idVal !== null && idVal !== undefined && idVal !== '') {
      next.set('job', String(idVal))
    } else {
      next.delete('job')
    }
    if (mobileSheet) {
      next.set('detail', '1')
    } else {
      next.delete('detail')
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace })
    }
  }

  // Fetch full job details ONLY on explicit click or missing deep-linked job (never on hover or auto-select)
  const fetchFullJobDetails = (targetId) => {
    if (!targetId) return
    setLoadingDetail(true)
    api.getJob(targetId)
      .then((res) => {
        if (res && typeof res === 'object') {
          setDetailCache((prev) => ({ ...prev, [String(targetId)]: res }))
          setSelectedJob((curr) =>
            curr && (String(curr.id) === String(targetId) || String(curr._id) === String(targetId))
              ? { ...curr, ...res }
              : res
          )
        }
      })
      .catch((err) => {
        if (err?.status === 410 || err?.data?.details?.expired || err?.data?.details?.unavailable) {
          setExpiredNoticeJob(
            err.data?.details?.job || {
              id: targetId,
              title: 'Job Opportunity',
              company: '7CodeArena Employer',
              status: err.data?.details?.status || 'Expired',
              expiryDate: err.data?.details?.expiryDate || null
            }
          )
        }
      })
      .finally(() => setLoadingDetail(false))
  }

  // Search input and autocomplete state (initialized from URL params if present)
  const [keywordInput, setKeywordInput] = useState(() => searchParams.get('q') || '')
  const [locationInput, setLocationInput] = useState(() => searchParams.get('location') || '')
  const [autoOpen, setAutoOpen] = useState(false)
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      const saved = localStorage.getItem('7codearena_recent_searches')
      return saved ? JSON.parse(saved) : ['React Developer', 'Remote Internship', 'Data Analyst']
    } catch {
      return ['React Developer', 'Remote Internship', 'Data Analyst']
    }
  })

  // Accordion collapsed state for filter sidebar
  const [collapsed, setCollapsed] = useState({
    categories: false,
    location: false,
    jobType: false,
    experience: false,
    salary: false,
    education: false,
    skills: false,
    datePosted: false,
    internships: false,
    company: false,
    additional: false
  })

  // Skill search box inside sidebar
  const [skillSearch, setSkillSearch] = useState('')
  const [customSkillInput, setCustomSkillInput] = useState('')

  const searchBoxRef = useRef(null)

  const showToast = (msg) => {
    setToastMsg(msg)
    setTimeout(() => setToastMsg(''), 2600)
  }

  const handleSaveSearchAlert = async () => {
    const title = filters.keyword
      ? `${filters.keyword} Alerts`
      : filters.categories[0]
        ? `${filters.categories[0]} Alerts`
        : 'Custom Search Alert'
    try {
      await api.createJobAlert({
        title,
        keyword: filters.keyword || filters.skills[0] || '',
        location: filters.location || '',
        jobType: filters.jobTypes[0] || 'All',
        workMode: filters.workModes[0] || 'All',
        minSalary: filters.salaryMin || 0,
        frequency: 'daily',
        channels: ['Email', 'In-App']
      })
      showToast(`Saved "${title}" to your Job Alerts!`)
    } catch (err) {
      showToast('Could not save job alert: ' + err.message)
    }
  }

  // Close suggestions when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setAutoOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Lock background scroll when mobile filter drawer is open

  // Save recent search
  const saveRecentSearch = (text) => {
    if (!text || !text.trim()) return
    const trimmed = text.trim()
    setRecentSearches(prev => {
      const filtered = prev.filter(s => s.toLowerCase() !== trimmed.toLowerCase())
      const updated = [trimmed, ...filtered].slice(0, 6)
      try { localStorage.setItem('7codearena_recent_searches', JSON.stringify(updated)) } catch {}
      return updated
    })
  }

  const clearRecentSearches = () => {
    setRecentSearches([])
    try { localStorage.removeItem('7codearena_recent_searches') } catch {}
  }

  // Trigger search from inputs
  const executeSearch = (kw = keywordInput, loc = locationInput) => {
    setFilters(prev => ({
      ...prev,
      keyword: kw,
      location: loc
    }))
    if (kw.trim()) saveRecentSearch(kw.trim())
    setAutoOpen(false)
  }

  const clearSearch = () => {
    setKeywordInput('')
    setLocationInput('')
    setFilters(prev => ({ ...prev, keyword: '', location: '' }))
    setAutoOpen(false)
  }

  // Autocomplete suggestions based on available jobs
  const suggestions = useMemo(() => {
    const q = keywordInput.trim().toLowerCase()
    if (!q || q.length < 2) return null

    const titles = new Set()
    const companies = new Set()
    const skillsMatched = new Set()
    const catsMatched = new Set()

    jobs.forEach(j => {
      if ((j.title || '').toLowerCase().includes(q)) titles.add(j.title)
      if ((j.company || '').toLowerCase().includes(q)) companies.add(j.company)
      if ((j.category || '').toLowerCase().includes(q)) catsMatched.add(j.category)
      ;(j.skills || []).forEach(s => {
        if (s.toLowerCase().includes(q)) skillsMatched.add(s)
      })
    })

    return {
      titles: Array.from(titles).slice(0, 4),
      companies: Array.from(companies).slice(0, 3),
      skills: Array.from(skillsMatched).slice(0, 4),
      categories: Array.from(catsMatched).slice(0, 3)
    }
  }, [jobs, keywordInput])

  // Filter toggle helpers
  const toggleArrayItem = (key, item) => {
    setFilters(prev => {
      const current = prev[key] || []
      const next = current.includes(item) ? current.filter(x => x !== item) : [...current, item]
      return { ...prev, [key]: next }
    })
  }

  const toggleBoolean = (key) => {
    setFilters(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const clearFilterKey = (key, defaultVal) => {
    setFilters(prev => ({ ...prev, [key]: defaultVal }))
  }

  const resetAllFilters = () => {
    setFilters(initialFilters)
    setKeywordInput('')
    setLocationInput('')
  }

  const toggleAccordion = (name) => {
    setCollapsed(prev => ({ ...prev, [name]: !prev[name] }))
  }

  // Add custom skill to filter
  const handleAddCustomSkill = (e) => {
    e.preventDefault()
    if (!customSkillInput.trim()) return
    const skill = customSkillInput.trim()
    if (!filters.skills.includes(skill)) {
      setFilters(prev => ({ ...prev, skills: [...prev.skills, skill] }))
    }
    setCustomSkillInput('')
  }

  // ============================================================================
  // CLIENT-SIDE MULTI-FACET FILTERING ENGINE
  // ============================================================================
  const filteredJobs = useMemo(() => {
    let list = [...jobs]

    // 1. Keyword search (multi-keyword tokens)
    if (filters.keyword && filters.keyword.trim()) {
      const tokens = filters.keyword.trim().toLowerCase().split(/\s+/).filter(Boolean)
      list = list.filter(j => {
        const corpus = [
          j.title || '',
          j.company || '',
          j.category || '',
          j.loc || '',
          j.state || '',
          j.dept || '',
          j.desc || '',
          ...(j.skills || [])
        ].join(' ').toLowerCase()
        return tokens.every(t => corpus.includes(t))
      })
    }

    // 2. Location search
    if (filters.location && filters.location.trim()) {
      const locQ = filters.location.trim().toLowerCase()
      list = list.filter(j => {
        const locStr = [j.loc || '', j.state || '', j.country || '', j.mode || ''].join(' ').toLowerCase()
        return locStr.includes(locQ)
      })
    }

    // 3. Category filter (multi-select)
    if (filters.categories.length > 0) {
      list = list.filter(j => {
        const c = (j.category || j.dept || '').toLowerCase()
        return filters.categories.some(cat => c.includes(cat.toLowerCase()) || cat.toLowerCase().includes(c))
      })
    }

    // 4. Work Mode filter (Remote, Hybrid, On-site)
    if (filters.workModes.length > 0) {
      list = list.filter(j => {
        const jMode = normalizeClientFilterToken(j.mode || j.workMode || '')
        return filters.workModes.some(m => normalizeClientFilterToken(m) === jMode)
      })
    }

    // 5. Job Type filter (Full-time, Internship, etc.)
    if (filters.jobTypes.length > 0) {
      list = list.filter(j => {
        const jType = (j.type || j.employmentType || '').toLowerCase()
        return filters.jobTypes.some(t => {
          const target = t.toLowerCase()
          return jType.includes(target) || (target.includes('intern') && jType.includes('intern'))
        })
      })
    }

    // 6. Experience Level filter
    if (filters.experienceLevels.length > 0) {
      list = list.filter(j => {
        const jExp = normalizeClientFilterToken(j.expLevel || j.experienceLevel || j.exp || '')
        return filters.experienceLevels.some(e => {
          const reqExp = normalizeClientFilterToken(e)
          if (reqExp.includes('fresher') && (jExp.includes('fresher') || jExp.includes('0-1') || jExp.includes('entry'))) {
            return true
          }
          return jExp && (jExp.includes(reqExp) || reqExp.includes(jExp))
        })
      })
    }

    // 7. Salary & Stipend filter
    if (filters.salaryPeriod === 'Yearly') {
      if (filters.salaryMin > 0) {
        list = list.filter(j => getSalaryNumber(j) >= filters.salaryMin)
      }
      if (filters.salaryMax < 4000000) {
        list = list.filter(j => getSalaryNumber(j) <= filters.salaryMax)
      }
    } else {
      // Monthly Stipend comparison
      if (filters.internshipStipendMin > 0) {
        list = list.filter(j => getMonthlyStipendNumber(j) >= filters.internshipStipendMin)
      }
    }

    // Preset salary checks
    if (filters.salaryPresets.length > 0) {
      list = list.filter(j => {
        const ann = getSalaryNumber(j)
        const mo = getMonthlyStipendNumber(j)
        return filters.salaryPresets.some(preset => {
          if (preset === 'Below ₹10,000') return mo < 10000
          if (preset === '₹10,000–₹20,000') return mo >= 10000 && mo <= 20000
          if (preset === '₹20,000–₹30,000') return mo >= 20000 && mo <= 30000
          if (preset === '₹30,000–₹50,000') return mo >= 30000 && mo <= 50000
          if (preset === '₹50,000–₹1,00,000') return mo >= 50000 && mo <= 100000
          if (preset === '₹1 LPA–₹3 LPA') return ann >= 100000 && ann <= 300000
          if (preset === '₹3 LPA–₹5 LPA') return ann >= 300000 && ann <= 500000
          if (preset === '₹5 LPA–₹10 LPA') return ann >= 500000 && ann <= 1000000
          if (preset === '₹10 LPA+') return ann >= 1000000
          return false
        })
      })
    }

    // 8. Education Qualifications
    if (filters.educationQualifications.length > 0) {
      list = list.filter(j => {
        const elig = (j.elig || '' + ' ' + (j.education || '')).toLowerCase()
        return filters.educationQualifications.some(edu => elig.includes(edu.toLowerCase()))
      })
    }

    // Minimum CGPA
    if (filters.minCgpa > 0) {
      list = list.filter(j => {
        const reqCgpa = parseFloat(j.cgpa || '0')
        return reqCgpa <= filters.minCgpa || reqCgpa === 0
      })
    }

    // Backlogs accepted
    if (filters.backlogsAccepted === 'yes') {
      list = list.filter(j => parseInt(j.backlogs || '0', 10) > 0)
    } else if (filters.backlogsAccepted === 'no') {
      list = list.filter(j => parseInt(j.backlogs || '0', 10) === 0)
    }

    // 9. Technical Skills filter (multi-select: matches if job has any)
    if (filters.skills.length > 0) {
      list = list.filter(j => {
        const jobSkills = (j.skills || []).map(s => s.toLowerCase())
        return filters.skills.some(reqSkill => jobSkills.some(js => js.includes(reqSkill.toLowerCase())))
      })
    }

    // 10. Date posted filter
    if (filters.datePosted !== 'Any Time') {
      const maxHours =
        filters.datePosted === 'Last 24 Hours' ? 24 :
        filters.datePosted === 'Last 3 Days' ? 72 :
        filters.datePosted === 'Last 7 Days' ? 168 :
        filters.datePosted === 'Last 15 Days' ? 360 :
        filters.datePosted === 'Last 30 Days' ? 720 : Infinity
      list = list.filter(j => (j.postedHours || 24) <= maxHours)
    }

    // 11. Internship specials
    if (filters.internshipDuration.length > 0) {
      list = list.filter(j => j.duration && filters.internshipDuration.includes(j.duration))
    }
    if (filters.internshipStartDate !== 'any') {
      list = list.filter(j => (j.startDate || '').toLowerCase() === filters.internshipStartDate.toLowerCase())
    }
    if (filters.workFromHome) {
      list = list.filter(j => j.mode === 'Remote')
    }
    if (filters.partTimeInternship) {
      list = list.filter(j => (j.type || '').toLowerCase().includes('part-time'))
    }
    if (filters.paidOnly) {
      list = list.filter(j => j.paid !== false)
    }
    if (filters.unpaidOnly) {
      list = list.filter(j => j.paid === false)
    }
    if (filters.ppoAvailable) {
      list = list.filter(j => j.ppo === true)
    }
    if (filters.certificateProvided) {
      list = list.filter(j => j.certificate === true)
    }
    if (filters.earlyApplicant) {
      list = list.filter(j => (j.apps || 0) < 25)
    }
    if (filters.fastResponse) {
      list = list.filter(j => j.fastResponse === true)
    }

    // 12. Company Filters
    if (filters.companyName.trim()) {
      const compQ = filters.companyName.trim().toLowerCase()
      list = list.filter(j => (j.company || '').toLowerCase().includes(compQ))
    }
    if (filters.companyTypes.length > 0) {
      list = list.filter(j => filters.companyTypes.includes(j.companyType))
    }
    if (filters.industries.length > 0) {
      list = list.filter(j => filters.industries.includes(j.industry))
    }
    if (filters.verifiedOnly) {
      list = list.filter(j => j.verified === true)
    }
    if (filters.directEmployerOnly) {
      list = list.filter(j => j.directEmployer === true)
    }

    // 13. Additional Perks
    if (filters.easyApplyOnly) {
      list = list.filter(j => j.easyApply === true)
    }
    if (filters.immediateJoiningOnly) {
      list = list.filter(j => j.immediate === true)
    }
    if (filters.walkinOnly) {
      list = list.filter(j => j.walkin === true)
    }
    if (filters.relocationOnly) {
      list = list.filter(j => j.relocation === true)
    }
    if (filters.visaOnly) {
      list = list.filter(j => j.visa === true)
    }
    if (filters.activeOnly) {
      list = list.filter(j => (j.status || 'Active') !== 'Closed')
    }

    // 14. Sorting System
    const sorted = [...list]
    if (sort === 'match') {
      sorted.sort((a, b) => (b.match || 0) - (a.match || 0))
    } else if (sort === 'latest') {
      sorted.sort((a, b) => (a.postedHours || 999) - (b.postedHours || 999) || (b.id - a.id))
    } else if (sort === 'oldest') {
      sorted.sort((a, b) => (b.postedHours || 0) - (a.postedHours || 0) || (a.id - b.id))
    } else if (sort === 'salary_high') {
      sorted.sort((a, b) => getSalaryNumber(b) - getSalaryNumber(a))
    } else if (sort === 'salary_low') {
      sorted.sort((a, b) => getSalaryNumber(a) - getSalaryNumber(b))
    } else if (sort === 'popular') {
      sorted.sort((a, b) => (b.apps || 0) - (a.apps || 0))
    } else if (sort === 'least_apps') {
      sorted.sort((a, b) => (a.apps || 0) - (b.apps || 0))
    }

    return sorted
  }, [jobs, filters, sort])

  const PAGE_SIZE = 12
  const [page, setPage] = useState(() => Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1))

  // Sync filters, sort & page into shareable URLSearchParams
  useEffect(() => {
    const next = new URLSearchParams()
    if (filters.keyword.trim()) next.set('q', filters.keyword.trim())
    if (filters.location.trim()) next.set('location', filters.location.trim())
    if (filters.workModes.length) next.set('mode', filters.workModes.join(','))
    if (filters.categories.length) next.set('category', filters.categories.join(','))
    if (filters.jobTypes.length) next.set('type', filters.jobTypes.join(','))
    if (filters.experienceLevels.length) next.set('exp', filters.experienceLevels.join(','))
    if (filters.skills.length) next.set('skills', filters.skills.join(','))
    if (filters.salaryMin > 0) next.set('minSalary', String(filters.salaryMin))
    if (filters.salaryMax < 4000000) next.set('maxSalary', String(filters.salaryMax))
    if (filters.datePosted && filters.datePosted !== 'Any Time') next.set('posted', filters.datePosted)
    if (filters.companyName.trim()) next.set('company', filters.companyName.trim())
    if (filters.verifiedOnly) next.set('verified', 'true')
    if (filters.easyApplyOnly) next.set('easyApply', 'true')
    if (filters.ppoAvailable) next.set('ppo', 'true')
    if (sort && sort !== 'match') next.set('sort', sort)
    if (page > 1) next.set('page', String(page))
    const preservedJob = searchParams.get('job')
    if (preservedJob) next.set('job', preservedJob)
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next, { replace: true })
    }
  }, [filters, sort, page])

  // Server-side search/filter/sort query using shared pagination utility
  const [reloadTick, setReloadTick] = useState(0)
  useEffect(() => {
    let active = true
    const params = {
      page,
      limit: PAGE_SIZE,
      sort: sort === 'match' ? 'relevance' : sort
    }
    if (filters.keyword.trim()) params.q = filters.keyword.trim()
    if (filters.location.trim()) params.location = filters.location.trim()
    if (filters.workModes.length) params.mode = filters.workModes.join(',')
    if (filters.categories.length) params.category = filters.categories.join(',')
    if (filters.jobTypes.length) params.type = filters.jobTypes.join(',')
    if (filters.experienceLevels.length) params.exp = filters.experienceLevels.join(',')
    if (filters.skills.length) params.skills = filters.skills.join(',')
    if (filters.salaryMin > 0) params.minSalary = filters.salaryMin
    if (filters.salaryMax < 4000000) params.maxSalary = filters.salaryMax
    if (filters.datePosted && filters.datePosted !== 'Any Time') params.posted = filters.datePosted
    if (filters.companyName.trim()) params.company = filters.companyName.trim()
    if (filters.verifiedOnly) params.verified = 'true'
    if (filters.easyApplyOnly) params.easyApply = 'true'
    if (filters.ppoAvailable) params.ppo = 'true'

    setServerState(prev => ({ ...prev, loading: true, error: '' }))
    api.getJobs(params)
      .then((res) => {
        if (!active) return
        if (Array.isArray(res)) {
          setServerState({ jobs: res, total: res.length, totalPages: 1, loading: false, error: '' })
        } else if (res && Array.isArray(res.jobs)) {
          setServerState({
            jobs: res.jobs,
            total: res.pagination?.total ?? res.total ?? res.jobs.length,
            totalPages: res.pagination?.totalPages ?? 1,
            loading: false,
            error: ''
          })
        } else {
          setServerState(prev => ({ ...prev, loading: false }))
        }
      })
      .catch((err) => {
        if (!active) return
        setServerState(prev => ({
          ...prev,
          loading: false,
          error: err.message || 'Could not load jobs from server.'
        }))
      })
    return () => { active = false }
  }, [filters, sort, page, reloadTick])

  const useServerList = Array.isArray(serverState.jobs)
  const displayedTotal = useServerList ? serverState.total : filteredJobs.length
  const totalPages = useServerList
    ? Math.max(1, serverState.totalPages)
    : Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginatedJobs = useMemo(() => {
    if (useServerList) return serverState.jobs
    const start = (safePage - 1) * PAGE_SIZE
    return filteredJobs.slice(start, start + PAGE_SIZE)
  }, [useServerList, serverState.jobs, filteredJobs, safePage])

  const urlJobId = paramJobId || searchParams.get('job')

  const fallbackSelectedJob = useMemo(() => {
    if (urlJobId) {
      const fromPage = paginatedJobs.find((j) => String(j.id) === String(urlJobId) || String(j._id) === String(urlJobId))
      if (fromPage) return fromPage
      const fromCtx = jobs.find((j) => String(j.id) === String(urlJobId) || String(j._id) === String(urlJobId))
      if (fromCtx) return fromCtx
    }
    return paginatedJobs[0] || null
  }, [urlJobId, paginatedJobs, jobs])

  const effectiveSelectedJob = useMemo(() => {
    const base = selectedJob || fallbackSelectedJob
    if (!base) return null
    const key = String(base.id ?? base._id ?? '')
    return detailCache[key] ? { ...base, ...detailCache[key] } : base
  }, [selectedJob, fallbackSelectedJob, detailCache])

  // Auto-select first job or resolve URL ?job=<id> cleanly without firing view-count hits
  useEffect(() => {
    if (urlJobId) {
      const existing =
        paginatedJobs.find((j) => String(j.id) === String(urlJobId) || String(j._id) === String(urlJobId)) ||
        jobs.find((j) => String(j.id) === String(urlJobId) || String(j._id) === String(urlJobId))
      if (existing) {
        if ((existing.effectiveStatus || existing.status || 'Active') === 'Expired') {
          setExpiredNoticeJob(existing)
        } else {
          setExpiredNoticeJob(null)
          setSelectedJob(existing)
        }
        return
      }
      if (!serverState.loading && deepLinkedFetchRef.current !== String(urlJobId)) {
        deepLinkedFetchRef.current = String(urlJobId)
        fetchFullJobDetails(urlJobId)
      }
      return
    }

    if (paginatedJobs.length > 0) {
      const first = paginatedJobs[0]
      setExpiredNoticeJob(null)
      setSelectedJob(first)
      updateJobParam(first, { replace: true, mobileSheet: false })
    } else if (!serverState.loading) {
      setSelectedJob(null)
    }
  }, [urlJobId, paginatedJobs, jobs, serverState.loading])

  // Load non-view-incrementing similar jobs and application check when selected job changes
  useEffect(() => {
    const activeId = effectiveSelectedJob?.id ?? effectiveSelectedJob?._id
    setServerCheckedApplied(false)
    if (!activeId) {
      setSimilarJobs([])
      return
    }
    let active = true
    api.getSimilarJobs(activeId)
      .then((res) => {
        if (!active) return
        const list = Array.isArray(res) ? res : (res?.jobs || [])
        if (list.length > 0) {
          setSimilarJobs(list)
        } else {
          setSimilarJobs(
            jobs.filter((x) => String(x.id) !== String(activeId) && (x.status || 'Active') !== 'Closed').slice(0, 3)
          )
        }
      })
      .catch(() => {
        if (!active) return
        setSimilarJobs(
          jobs.filter((x) => String(x.id) !== String(activeId) && (x.status || 'Active') !== 'Closed').slice(0, 3)
        )
      })
    if (getAuthToken()) {
      api.checkJobApplication(activeId)
        .then((res) => {
          if (active && res?.applied) setServerCheckedApplied(true)
        })
        .catch(() => {})
    }
    return () => { active = false }
  }, [effectiveSelectedJob?.id, effectiveSelectedJob?._id, jobs])

  // Lock background scroll cleanly when mobile filter drawer or mobile detail sheet is open
  useScrollLock(mobileDrawerOpen || mobileDetailOpen)

  const handleSelectJob = (job, { userClicked = true } = {}) => {
    if (!job) return
    const idVal = job.id ?? job._id
    if ((job.effectiveStatus || job.status || 'Active') === 'Expired') {
      setExpiredNoticeJob(job)
    } else {
      setExpiredNoticeJob(null)
    }
    setSelectedJob(job)
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < BREAKPOINTS.md
    updateJobParam(job, {
      replace: !isMobileViewport && !userClicked,
      mobileSheet: Boolean(userClicked && isMobileViewport)
    })
    if (userClicked && idVal) {
      fetchFullJobDetails(idVal)
    }
  }

  const handleListKeyDown = (e, idx) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    if (!paginatedJobs.length) return
    e.preventDefault()
    const nextIdx = e.key === 'ArrowDown'
      ? Math.min(paginatedJobs.length - 1, idx + 1)
      : Math.max(0, idx - 1)
    const nextJob = paginatedJobs[nextIdx]
    if (!nextJob) return
    setExpiredNoticeJob(null)
    setSelectedJob(nextJob)
    updateJobParam(nextJob, { replace: true, mobileSheet: false })
    const el = listContainerRef.current?.querySelector(`[data-job-idx="${nextIdx}"]`)
    if (el) {
      el.focus()
      el.scrollIntoView?.({ block: 'nearest' })
    }
  }

  const handleMobileBack = () => {
    if (typeof window !== 'undefined' && searchParams.get('detail') === '1' && window.history.length > 1) {
      navigate(-1)
      return
    }
    const next = new URLSearchParams(searchParams)
    next.delete('detail')
    setSearchParams(next, { replace: true })
  }

  const handleDetailApply = (job) => {
    if (!getAuthToken()) {
      window.dispatchEvent(new CustomEvent('7ca-open-auth', { detail: { mode: 'login', defaultRole: 'user' } }))
      showToast('Please sign in to apply for jobs.')
      return
    }
    setApplyModalJob(job)
  }

  const handleDetailSave = async (job) => {
    if (!getAuthToken()) {
      window.dispatchEvent(new CustomEvent('7ca-open-auth', { detail: { mode: 'login', defaultRole: 'user' } }))
      showToast('Sign in to bookmark jobs!')
      return
    }
    const currentlySaved = saved.some((sid) => String(sid) === String(job.id))
    try {
      await toggleSave(job.id)
      showToast(currentlySaved ? 'Job removed from bookmarks' : 'Job saved to bookmarks!')
    } catch (err) {
      showToast(err.message || 'Could not update bookmark.')
    }
  }

  const handleDetailShare = (job) => {
    const idVal = job?.id ?? job?._id
    const shareUrl = typeof window !== 'undefined'
      ? `${window.location.origin}/jobs?job=${encodeURIComponent(idVal)}`
      : `/jobs?job=${idVal}`
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl)
      showToast(`Shareable link for "${job.title}" copied!`)
    } else {
      showToast(`Share link: ${shareUrl}`)
    }
  }

  useEffect(() => {
    setPage(1)
  }, [filters, sort])

  // Count active filters for badge
  const activeFilterCount = useMemo(() => {
    let count = 0
    if (filters.keyword) count++
    if (filters.location) count++
    count += filters.categories.length
    count += filters.workModes.length
    count += filters.jobTypes.length
    count += filters.experienceLevels.length
    count += filters.skills.length
    count += filters.salaryPresets.length
    count += filters.educationQualifications.length
    count += filters.companyTypes.length
    count += filters.industries.length
    count += filters.internshipDuration.length
    if (filters.salaryMin > 0 || filters.salaryMax < 4000000) count++
    if (filters.internshipStipendMin > 0) count++
    if (filters.datePosted !== 'Any Time') count++
    if (filters.minCgpa > 0) count++
    if (filters.backlogsAccepted !== 'any') count++
    if (filters.internshipStartDate !== 'any') count++
    if (filters.workFromHome) count++
    if (filters.partTimeInternship) count++
    if (filters.paidOnly) count++
    if (filters.unpaidOnly) count++
    if (filters.ppoAvailable) count++
    if (filters.certificateProvided) count++
    if (filters.earlyApplicant) count++
    if (filters.fastResponse) count++
    if (filters.verifiedOnly) count++
    if (filters.directEmployerOnly) count++
    if (filters.easyApplyOnly) count++
    if (filters.immediateJoiningOnly) count++
    if (filters.walkinOnly) count++
    if (filters.relocationOnly) count++
    if (filters.visaOnly) count++
    return count
  }, [filters])

  // Filter Sidebar Component (rendered in desktop rail and mobile drawer)
  const FilterSidebarContent = (
    <div className="filter-sidebar-inner">
      <div className="filter-sidebar-header">
        <div className="row items-center" style={{ gap: 8 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
          </svg>
          <span style={{ fontWeight: 750, fontSize: 16 }}>All Filters</span>
          {activeFilterCount > 0 && (
            <span className="active-count-badge">{activeFilterCount}</span>
          )}
        </div>
        {activeFilterCount > 0 && (
          <button type="button" className="btn-text-clear" onClick={resetAllFilters}>
            Clear All
          </button>
        )}
      </div>

      {/* SECTION 1: WORK MODE */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('location')}>
          <span>Work Mode</span>
          <span className="arrow-icon">{collapsed.location ? '▼' : '▲'}</span>
        </div>
        {!collapsed.location && (
          <div className="filter-group-body">
            <div className="pill-checkbox-group">
              {workModesList.map(mode => (
                <button
                  type="button"
                  key={mode}
                  className={'pill-filter-btn ' + (filters.workModes.includes(mode) ? 'active' : '')}
                  onClick={() => toggleArrayItem('workModes', mode)}
                >
                  <span className={'mode-dot ' + mode.toLowerCase()} />
                  {mode}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 2: JOB CATEGORY */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('categories')}>
          <div className="row items-center" style={{ gap: 6 }}>
            <span>Job Category</span>
            {filters.categories.length > 0 && (
              <span className="section-count-tag">{filters.categories.length}</span>
            )}
          </div>
          <span className="arrow-icon">{collapsed.categories ? '▼' : '▲'}</span>
        </div>
        {!collapsed.categories && (
          <div className="filter-group-body">
            <div className="scrollable-checklist">
              {categoriesList.map(cat => {
                const count = jobs.filter(j => (j.category || j.dept || '').toLowerCase().includes(cat.toLowerCase())).length
                return (
                  <label key={cat} className="custom-check-row">
                    <input
                      type="checkbox"
                      checked={filters.categories.includes(cat)}
                      onChange={() => toggleArrayItem('categories', cat)}
                    />
                    <span className="check-label">{cat}</span>
                    <span className="check-count">{count}</span>
                  </label>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 3: LOCATION & CITIES */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('cities')}>
          <span>Popular Cities</span>
          <span className="arrow-icon">{collapsed.cities ? '▼' : '▲'}</span>
        </div>
        {!collapsed.cities && (
          <div className="filter-group-body">
            <div className="scrollable-checklist">
              {popularCitiesList.map(city => (
                <label key={city} className="custom-check-row">
                  <input
                    type="checkbox"
                    checked={filters.location.toLowerCase() === city.toLowerCase()}
                    onChange={() => setFilters(prev => ({
                      ...prev,
                      location: prev.location.toLowerCase() === city.toLowerCase() ? '' : city
                    }))}
                  />
                  <span className="check-label">{city}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 4: JOB TYPE */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('jobType')}>
          <div className="row items-center" style={{ gap: 6 }}>
            <span>Job Type</span>
            {filters.jobTypes.length > 0 && (
              <span className="section-count-tag">{filters.jobTypes.length}</span>
            )}
          </div>
          <span className="arrow-icon">{collapsed.jobType ? '▼' : '▲'}</span>
        </div>
        {!collapsed.jobType && (
          <div className="filter-group-body">
            {jobTypesList.map(t => (
              <label key={t} className="custom-check-row">
                <input
                  type="checkbox"
                  checked={filters.jobTypes.includes(t)}
                  onChange={() => toggleArrayItem('jobTypes', t)}
                />
                <span className="check-label">{t}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 5: EXPERIENCE LEVEL */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('experience')}>
          <div className="row items-center" style={{ gap: 6 }}>
            <span>Experience Level</span>
            {filters.experienceLevels.length > 0 && (
              <span className="section-count-tag">{filters.experienceLevels.length}</span>
            )}
          </div>
          <span className="arrow-icon">{collapsed.experience ? '▼' : '▲'}</span>
        </div>
        {!collapsed.experience && (
          <div className="filter-group-body">
            <div className="scrollable-checklist">
              {expLevelsList.map(exp => (
                <label key={exp} className="custom-check-row">
                  <input
                    type="checkbox"
                    checked={filters.experienceLevels.includes(exp)}
                    onChange={() => toggleArrayItem('experienceLevels', exp)}
                  />
                  <span className="check-label">{exp}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* SECTION 6: SALARY & STIPEND */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('salary')}>
          <span>Salary / Stipend</span>
          <span className="arrow-icon">{collapsed.salary ? '▼' : '▲'}</span>
        </div>
        {!collapsed.salary && (
          <div className="filter-group-body">
            {/* Period Switcher */}
            <div className="segmented-period-control">
              <button
                type="button"
                className={filters.salaryPeriod === 'Yearly' ? 'active' : ''}
                onClick={() => setFilters(prev => ({ ...prev, salaryPeriod: 'Yearly' }))}
              >
                Yearly (LPA)
              </button>
              <button
                type="button"
                className={filters.salaryPeriod === 'Monthly' ? 'active' : ''}
                onClick={() => setFilters(prev => ({ ...prev, salaryPeriod: 'Monthly' }))}
              >
                Monthly (Stipend)
              </button>
            </div>

            {filters.salaryPeriod === 'Yearly' ? (
              <div style={{ marginTop: 12 }}>
                <div className="range-labels">
                  <span>Min: ₹{(filters.salaryMin / 100000).toFixed(1)} LPA</span>
                  <span>Max: ₹{(filters.salaryMax / 100000).toFixed(0)} LPA</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="4000000"
                  step="100000"
                  value={filters.salaryMin}
                  onChange={(e) => setFilters(prev => ({ ...prev, salaryMin: Number(e.target.value) }))}
                  className="salary-slider"
                />
                <div className="quick-presets-grid" style={{ marginTop: 10 }}>
                  {salaryPresetsList.map(p => (
                    <label key={p} className="custom-check-row compact">
                      <input
                        type="checkbox"
                        checked={filters.salaryPresets.includes(p)}
                        onChange={() => toggleArrayItem('salaryPresets', p)}
                      />
                      <span className="check-label">{p}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ marginTop: 12 }}>
                <span className="range-labels">Minimum Monthly Stipend</span>
                <div className="quick-presets-grid">
                  {monthlyStipendPresetsList.map(item => (
                    <button
                      type="button"
                      key={item.label}
                      className={'btn-chip-pill ' + (filters.internshipStipendMin === item.val ? 'active' : '')}
                      onClick={() => setFilters(prev => ({ ...prev, internshipStipendMin: item.val }))}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* SECTION 7: TECHNICAL SKILLS */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('skills')}>
          <div className="row items-center" style={{ gap: 6 }}>
            <span>Technical Skills</span>
            {filters.skills.length > 0 && (
              <span className="section-count-tag">{filters.skills.length}</span>
            )}
          </div>
          <span className="arrow-icon">{collapsed.skills ? '▼' : '▲'}</span>
        </div>
        {!collapsed.skills && (
          <div className="filter-group-body">
            <input
              type="text"
              placeholder="Search skills (e.g. React)..."
              value={skillSearch}
              onChange={(e) => setSkillSearch(e.target.value)}
              className="filter-search-input"
            />
            <div className="scrollable-checklist" style={{ maxHeight: 180, marginTop: 8 }}>
              {popularSkillsList
                .filter(s => s.toLowerCase().includes(skillSearch.toLowerCase()))
                .map(s => (
                  <label key={s} className="custom-check-row">
                    <input
                      type="checkbox"
                      checked={filters.skills.includes(s)}
                      onChange={() => toggleArrayItem('skills', s)}
                    />
                    <span className="check-label">{s}</span>
                  </label>
                ))}
            </div>

            {/* Custom Skill Adder */}
            <form onSubmit={handleAddCustomSkill} className="custom-skill-form">
              <input
                type="text"
                placeholder="+ Add custom skill"
                value={customSkillInput}
                onChange={(e) => setCustomSkillInput(e.target.value)}
              />
              <button type="submit" disabled={!customSkillInput.trim()}>Add</button>
            </form>
          </div>
        )}
      </div>

      {/* SECTION 8: EDUCATION QUALIFICATION */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('education')}>
          <div className="row items-center" style={{ gap: 6 }}>
            <span>Education & Eligibility</span>
            {filters.educationQualifications.length > 0 && (
              <span className="section-count-tag">{filters.educationQualifications.length}</span>
            )}
          </div>
          <span className="arrow-icon">{collapsed.education ? '▼' : '▲'}</span>
        </div>
        {!collapsed.education && (
          <div className="filter-group-body">
            <div className="scrollable-checklist" style={{ maxHeight: 160 }}>
              {educationOptionsList.map(edu => (
                <label key={edu} className="custom-check-row">
                  <input
                    type="checkbox"
                    checked={filters.educationQualifications.includes(edu)}
                    onChange={() => toggleArrayItem('educationQualifications', edu)}
                  />
                  <span className="check-label">{edu}</span>
                </label>
              ))}
            </div>

            <div style={{ marginTop: 12 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>Minimum CGPA Requirement</span>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                {[0, 6.0, 6.5, 7.0, 7.5, 8.0].map(c => (
                  <button
                    type="button"
                    key={c}
                    className={'btn-chip-pill ' + (filters.minCgpa === c ? 'active' : '')}
                    onClick={() => setFilters(prev => ({ ...prev, minCgpa: c }))}
                  >
                    {c === 0 ? 'Any' : `${c}+`}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>Backlogs Allowed</span>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                {[
                  { label: 'Any', val: 'any' },
                  { label: 'No Backlogs', val: 'no' },
                  { label: 'Backlogs OK', val: 'yes' }
                ].map(b => (
                  <button
                    type="button"
                    key={b.val}
                    className={'btn-chip-pill ' + (filters.backlogsAccepted === b.val ? 'active' : '')}
                    onClick={() => setFilters(prev => ({ ...prev, backlogsAccepted: b.val }))}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 9: DATE POSTED */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('datePosted')}>
          <span>Date Posted</span>
          <span className="arrow-icon">{collapsed.datePosted ? '▼' : '▲'}</span>
        </div>
        {!collapsed.datePosted && (
          <div className="filter-group-body">
            {datePostedOptionsList.map(d => (
              <label key={d} className="custom-check-row">
                <input
                  type="radio"
                  name="datePosted"
                  checked={filters.datePosted === d}
                  onChange={() => setFilters(prev => ({ ...prev, datePosted: d }))}
                />
                <span className="check-label">{d}</span>
              </label>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 10: INTERNSHIP-SPECIFIC FILTERS */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('internships')}>
          <span>Internship Perks & Duration</span>
          <span className="arrow-icon">{collapsed.internships ? '▼' : '▲'}</span>
        </div>
        {!collapsed.internships && (
          <div className="filter-group-body">
            <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>Duration</span>
            <div className="row wrap" style={{ gap: 6, margin: '6px 0 10px 0' }}>
              {internshipDurationsList.map(dur => (
                <button
                  type="button"
                  key={dur}
                  className={'btn-chip-pill ' + (filters.internshipDuration.includes(dur) ? 'active' : '')}
                  onClick={() => toggleArrayItem('internshipDuration', dur)}
                >
                  {dur} {dur === 1 ? 'Month' : 'Months'}
                </button>
              ))}
            </div>

            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.ppoAvailable}
                onChange={() => toggleBoolean('ppoAvailable')}
              />
              <span className="check-label">🎓 Pre-Placement Offer (PPO)</span>
            </label>

            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.certificateProvided}
                onChange={() => toggleBoolean('certificateProvided')}
              />
              <span className="check-label">📜 Certificate Provided</span>
            </label>

            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.earlyApplicant}
                onChange={() => toggleBoolean('earlyApplicant')}
              />
              <span className="check-label">⚡ Early Applicant (&lt; 25 applied)</span>
            </label>

            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.fastResponse}
                onChange={() => toggleBoolean('fastResponse')}
              />
              <span className="check-label">⏱ Fast Response Employer</span>
            </label>
          </div>
        )}
      </div>

      {/* SECTION 11: COMPANY FILTERS */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('company')}>
          <span>Company & Employer</span>
          <span className="arrow-icon">{collapsed.company ? '▼' : '▲'}</span>
        </div>
        {!collapsed.company && (
          <div className="filter-group-body">
            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.verifiedOnly}
                onChange={() => toggleBoolean('verifiedOnly')}
              />
              <span className="check-label">✓ Verified Companies Only</span>
            </label>

            <div style={{ marginTop: 10 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>Company Type</span>
              <div style={{ marginTop: 6 }}>
                {companyTypesList.map(ct => (
                  <label key={ct} className="custom-check-row">
                    <input
                      type="checkbox"
                      checked={filters.companyTypes.includes(ct)}
                      onChange={() => toggleArrayItem('companyTypes', ct)}
                    />
                    <span className="check-label">{ct}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SECTION 12: ADDITIONAL FILTERS */}
      <div className="filter-group">
        <div className="filter-group-header" onClick={() => toggleAccordion('additional')}>
          <span>Additional Filters</span>
          <span className="arrow-icon">{collapsed.additional ? '▼' : '▲'}</span>
        </div>
        {!collapsed.additional && (
          <div className="filter-group-body">
            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.easyApplyOnly}
                onChange={() => toggleBoolean('easyApplyOnly')}
              />
              <span className="check-label">⚡ Easy Apply Available</span>
            </label>
            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.immediateJoiningOnly}
                onChange={() => toggleBoolean('immediateJoiningOnly')}
              />
              <span className="check-label">🚀 Immediate Joining</span>
            </label>
            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.walkinOnly}
                onChange={() => toggleBoolean('walkinOnly')}
              />
              <span className="check-label">🚶 Walk-in Interview</span>
            </label>
            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.relocationOnly}
                onChange={() => toggleBoolean('relocationOnly')}
              />
              <span className="check-label">✈ Relocation Assistance</span>
            </label>
            <label className="custom-check-row">
              <input
                type="checkbox"
                checked={filters.activeOnly}
                onChange={() => toggleBoolean('activeOnly')}
              />
              <span className="check-label">● Active Openings Only</span>
            </label>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="job-portal-container">
      {/* Toast Notification */}
      {toastMsg && <div className="job-portal-toast">{toastMsg}</div>}

      {/* Header section */}
      <div className="portal-header-area">
        <div className="header-titles">
          <h1>Explore Opportunities</h1>
          <p className="portal-subtitle">
            Discover verified jobs, internships, and high-impact tech roles matched with your skills and eligibility.
          </p>
        </div>
        <div className="header-meta-stats row wrap" style={{ gap: 8 }}>
          <span className="live-jobs-pill">
            <span className="pulse-dot" />
            {filteredJobs.length} {filteredJobs.length === 1 ? 'Job' : 'Jobs'} Available
          </span>
          {filterMeta?.stats && (
            <>
              <span className="live-jobs-pill" style={{ background: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0' }}>
                ✓ {filterMeta.stats.verifiedCompanies || 0} Verified Employers
              </span>
              <span className="live-jobs-pill" style={{ background: '#f5f3ff', color: '#6d28d9', borderColor: '#ddd6fe' }}>
                🌐 {filterMeta.stats.remoteJobs || 0} Remote Roles
              </span>
              <span className="live-jobs-pill" style={{ background: '#eff6ff', color: '#1d4ed8', borderColor: '#bfdbfe' }}>
                🎓 {filterMeta.stats.internships || 0} Internships
              </span>
            </>
          )}
        </div>
      </div>

      {/* ADVANCED DUAL SEARCH BAR SECTION */}
      <div className="search-bar-wrapper" ref={searchBoxRef}>
        <div className="dual-search-bar">
          {/* Keyword Search Input */}
          <div className="search-input-box keyword-box">
            <svg className="search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              placeholder="Job title, keywords, skills, or company..."
              value={keywordInput}
              onChange={(e) => {
                setKeywordInput(e.target.value)
                setAutoOpen(true)
              }}
              onFocus={() => setAutoOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') executeSearch()
              }}
            />
            {keywordInput && (
              <button
                type="button"
                className="clear-field-btn"
                onClick={() => {
                  setKeywordInput('')
                  executeSearch('', locationInput)
                }}
                title="Clear keyword"
              >
                ✕
              </button>
            )}
          </div>

          <div className="search-divider" />

          {/* Location Search Input */}
          <div className="search-input-box location-box">
            <svg className="search-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            <input
              type="text"
              placeholder="City, state, or 'Remote'..."
              value={locationInput}
              onChange={(e) => {
                setLocationInput(e.target.value)
                setAutoOpen(true)
              }}
              onFocus={() => setAutoOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') executeSearch()
              }}
            />
            {locationInput && (
              <button
                type="button"
                className="clear-field-btn"
                onClick={() => {
                  setLocationInput('')
                  executeSearch(keywordInput, '')
                }}
                title="Clear location"
              >
                ✕
              </button>
            )}
          </div>

          {/* Search Button */}
          <button
            type="button"
            className="search-submit-btn"
            onClick={() => executeSearch()}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <span>Search Jobs</span>
          </button>
        </div>

        {/* Autocomplete suggestions dropdown */}
        {autoOpen && suggestions && (
          <div className="autocomplete-dropdown">
            {suggestions.titles.length > 0 && (
              <div className="suggestion-group">
                <span className="suggestion-group-title">Job Titles</span>
                {suggestions.titles.map(t => (
                  <div
                    key={t}
                    className="suggestion-item"
                    onClick={() => {
                      setKeywordInput(t)
                      executeSearch(t, locationInput)
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect width="20" height="14" x="2" y="7" rx="2" />
                      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                    </svg>
                    <span>{t}</span>
                  </div>
                ))}
              </div>
            )}

            {suggestions.companies.length > 0 && (
              <div className="suggestion-group">
                <span className="suggestion-group-title">Companies</span>
                {suggestions.companies.map(c => (
                  <div
                    key={c}
                    className="suggestion-item"
                    onClick={() => {
                      setKeywordInput(c)
                      executeSearch(c, locationInput)
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M3 21h18M3 7v14M21 7v14M6 7V3h12v4" />
                    </svg>
                    <span>{c}</span>
                  </div>
                ))}
              </div>
            )}

            {suggestions.skills.length > 0 && (
              <div className="suggestion-group">
                <span className="suggestion-group-title">Skills</span>
                {suggestions.skills.map(s => (
                  <div
                    key={s}
                    className="suggestion-item"
                    onClick={() => {
                      setKeywordInput(s)
                      executeSearch(s, locationInput)
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="16 18 22 12 16 6" />
                      <polyline points="8 6 2 12 8 18" />
                    </svg>
                    <span>{s}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Popular Searches & Recent Searches */}
        <div className="search-tags-row">
          <div className="popular-tags-group">
            <span className="tags-label">Popular Searches:</span>
            <div className="tags-chips-list">
              {popularSearchesList.map(tag => (
                <button
                  type="button"
                  key={tag}
                  className="popular-tag-chip"
                  onClick={() => {
                    setKeywordInput(tag)
                    executeSearch(tag, locationInput)
                  }}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {recentSearches.length > 0 && (
            <div className="recent-tags-group">
              <span className="tags-label">Recent:</span>
              <div className="tags-chips-list">
                {recentSearches.map(item => (
                  <span key={item} className="recent-tag-chip">
                    <button
                      type="button"
                      className="recent-text-btn"
                      onClick={() => {
                        setKeywordInput(item)
                        executeSearch(item, locationInput)
                      }}
                    >
                      {item}
                    </button>
                    <button
                      type="button"
                      className="recent-del-btn"
                      onClick={() => setRecentSearches(prev => prev.filter(x => x !== item))}
                      title="Remove search"
                    >
                      ✕
                    </button>
                  </span>
                ))}
                <button type="button" className="recent-clear-all" onClick={clearRecentSearches}>
                  Clear
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MAIN THREE-ZONE SPLIT BODY LAYOUT */}
      <div className={`jobs-main-layout ${filtersCollapsed ? 'filters-collapsed' : ''}`}>
        {/* ZONE 1: COLLAPSIBLE DESKTOP FILTER SIDEBAR */}
        {!filtersCollapsed && (
          <aside className="desktop-filter-sidebar" aria-label="Job Filters">
            {FilterSidebarContent}
          </aside>
        )}

        {/* ZONE 2: JOB RESULTS LIST COLUMN */}
        <main className="job-results-column">
          {/* Top Control Bar: Filter collapse toggle, Mobile filter trigger, Results count, Sort dropdown */}
          <div className="results-top-control-bar">
            <div className="row items-center" style={{ gap: 8 }}>
              <button
                type="button"
                className="desktop-filter-toggle-btn"
                aria-expanded={!filtersCollapsed}
                onClick={() => setFiltersCollapsed((prev) => !prev)}
                title={filtersCollapsed ? 'Show Filters' : 'Hide Filters'}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
                <span>{filtersCollapsed ? 'Show Filters' : 'Hide Filters'}</span>
              </button>

              {/* Mobile Filter Button */}
              <button
                type="button"
                className="mobile-filter-trigger-btn"
                onClick={() => setMobileDrawerOpen(true)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="mobile-badge-num">{activeFilterCount}</span>
                )}
              </button>
            </div>

            {/* Results count text */}
            <div className="results-count-text">
              Showing <strong>{displayedTotal}</strong> {displayedTotal === 1 ? 'job' : 'jobs'}
              {filters.keyword && <span> for "<em>{filters.keyword}</em>"</span>}
              {filters.location && <span> in "<em>{filters.location}</em>"</span>}
            </div>

            {/* Right side controls: Save Alert, Sort By and View Toggle */}
            <div className="results-right-controls">
              <button
                type="button"
                className="sk-save-alert-btn"
                onClick={handleSaveSearchAlert}
                aria-label="Save as Job Alert"
                title="Save current search filters as a Job Alert"
              >
                <span aria-hidden="true">🔔</span>
                <span className="sk-alert-label-full">Save as Job Alert</span>
                <span className="sk-alert-label-short">Save Alert</span>
              </button>
              <div className="sort-select-wrapper">
                <span className="sort-label">Sort By:</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)} className="sort-dropdown" aria-label="Sort Jobs By">
                  {sortOptionsList.map(opt => (
                    <option key={opt.id} value={opt.id}>{opt.label}</option>
                  ))}
                </select>
              </div>

              <div className="view-mode-toggle">
                <button
                  type="button"
                  className={viewMode === 'grid' ? 'active' : ''}
                  onClick={() => setViewMode('grid')}
                  title="Grid Cards View"
                  aria-label="Grid Cards View"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={viewMode === 'compact' ? 'active' : ''}
                  onClick={() => setViewMode('compact')}
                  title="Compact View"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="8" y1="6" x2="21" y2="6" />
                    <line x1="8" y1="12" x2="21" y2="12" />
                    <line x1="8" y1="18" x2="21" y2="18" />
                    <line x1="3" y1="6" x2="3.01" y2="6" />
                    <line x1="3" y1="12" x2="3.01" y2="12" />
                    <line x1="3" y1="18" x2="3.01" y2="18" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* ACTIVE FILTER CHIPS (REMOVABLE) */}
          {activeFilterCount > 0 && (
            <div className="active-filter-chips-bar">
              <span className="chips-bar-label">Applied Filters:</span>
              <div className="chips-container">
                {filters.keyword && (
                  <span className="active-chip">
                    Keyword: "{filters.keyword}"
                    <button type="button" onClick={() => { setFilters(p => ({ ...p, keyword: '' })); setKeywordInput('') }}>✕</button>
                  </span>
                )}
                {filters.location && (
                  <span className="active-chip">
                    Location: "{filters.location}"
                    <button type="button" onClick={() => { setFilters(p => ({ ...p, location: '' })); setLocationInput('') }}>✕</button>
                  </span>
                )}
                {filters.workModes.map(m => (
                  <span className="active-chip" key={m}>
                    Mode: {m}
                    <button type="button" onClick={() => toggleArrayItem('workModes', m)}>✕</button>
                  </span>
                ))}
                {filters.categories.map(c => (
                  <span className="active-chip" key={c}>
                    Category: {c}
                    <button type="button" onClick={() => toggleArrayItem('categories', c)}>✕</button>
                  </span>
                ))}
                {filters.jobTypes.map(t => (
                  <span className="active-chip" key={t}>
                    Type: {t}
                    <button type="button" onClick={() => toggleArrayItem('jobTypes', t)}>✕</button>
                  </span>
                ))}
                {filters.experienceLevels.map(e => (
                  <span className="active-chip" key={e}>
                    Exp: {e}
                    <button type="button" onClick={() => toggleArrayItem('experienceLevels', e)}>✕</button>
                  </span>
                ))}
                {filters.skills.map(s => (
                  <span className="active-chip" key={s}>
                    Skill: {s}
                    <button type="button" onClick={() => toggleArrayItem('skills', s)}>✕</button>
                  </span>
                ))}
                {filters.salaryPresets.map(p => (
                  <span className="active-chip" key={p}>
                    {p}
                    <button type="button" onClick={() => toggleArrayItem('salaryPresets', p)}>✕</button>
                  </span>
                ))}
                {filters.educationQualifications.map(eq => (
                  <span className="active-chip" key={eq}>
                    Edu: {eq}
                    <button type="button" onClick={() => toggleArrayItem('educationQualifications', eq)}>✕</button>
                  </span>
                ))}
                {filters.companyTypes.map(ct => (
                  <span className="active-chip" key={ct}>
                    Company: {ct}
                    <button type="button" onClick={() => toggleArrayItem('companyTypes', ct)}>✕</button>
                  </span>
                ))}
                {filters.datePosted !== 'Any Time' && (
                  <span className="active-chip">
                    Posted: {filters.datePosted}
                    <button type="button" onClick={() => setFilters(p => ({ ...p, datePosted: 'Any Time' }))}>✕</button>
                  </span>
                )}
                {filters.ppoAvailable && (
                  <span className="active-chip">
                    PPO Available
                    <button type="button" onClick={() => toggleBoolean('ppoAvailable')}>✕</button>
                  </span>
                )}
                {filters.verifiedOnly && (
                  <span className="active-chip">
                    Verified Only
                    <button type="button" onClick={() => toggleBoolean('verifiedOnly')}>✕</button>
                  </span>
                )}
                {filters.easyApplyOnly && (
                  <span className="active-chip">
                    Easy Apply
                    <button type="button" onClick={() => toggleBoolean('easyApplyOnly')}>✕</button>
                  </span>
                )}
                <button type="button" className="clear-all-chips-link" onClick={resetAllFilters}>
                  Clear all filters
                </button>
              </div>
            </div>
          )}

          {/* LOADING & SERVER ERROR STATES */}
          {serverState.error && (
            <div className="rc-badge bad" role="alert" style={{ marginBottom: 12, padding: '8px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span>{serverState.error}</span>
              <Btn v="sm" onClick={() => setReloadTick(t => t + 1)}>Retry</Btn>
            </div>
          )}

          {/* JOBS LIST / SPLIT CARDS */}
          {serverState.loading && !paginatedJobs.length ? (
            <div className="jobs-skeleton-list" role="status" aria-label="Loading jobs">
              {[0, 1, 2, 3].map((sk) => (
                <div key={sk} className="job-card-skeleton">
                  <div className="skeleton-line lg" style={{ width: '58%' }} />
                  <div className="skeleton-line md" style={{ width: '38%' }} />
                  <div className="skeleton-line md" style={{ width: '80%' }} />
                </div>
              ))}
            </div>
          ) : paginatedJobs.length > 0 ? (
            <>
              <div
                ref={listContainerRef}
                role="listbox"
                aria-label="Job results list"
                className={viewMode === 'grid' ? 'jobs-grid-container' : 'jobs-compact-container'}
              >
                {paginatedJobs.map((j, idx) => {
                  const activeKey = effectiveSelectedJob ? String(effectiveSelectedJob.id ?? effectiveSelectedJob._id ?? '') : ''
                  const rowKey = String(j.id ?? j._id ?? idx)
                  return (
                    <JobCard
                      key={rowKey}
                      j={j}
                      cardIndex={idx}
                      isSelected={Boolean(activeKey && activeKey === rowKey)}
                      openDetails={(job) => handleSelectJob(job, { userClicked: true })}
                      onKeyDown={handleListKeyDown}
                      showToast={showToast}
                    />
                  )
                })}
              </div>
              {totalPages > 1 && (
                <div className="pagination-bar" role="navigation" aria-label="Job results pagination">
                  <span className="muted" style={{ fontSize: 13 }}>
                    Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, displayedTotal)} of {displayedTotal} opportunities
                  </span>
                  <div className="row" style={{ gap: 8 }}>
                    <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>
                      Previous
                    </Btn>
                    <span className="rc-badge primary">Page {safePage} / {totalPages}</span>
                    <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
                      Next
                    </Btn>
                  </div>
                </div>
              )}
            </>
          ) : jobs.length === 0 && activeFilterCount === 0 ? (
            <div className="empty-jobs-state">
              <h3>No active openings published yet</h3>
              <p>Verified companies will appear here as soon as new roles go live. Check Companies directory or Salary Insights in the meantime.</p>
              <Link to="/companies" className="rc-btn primary">Browse Companies</Link>
            </div>
          ) : (
            <div className="empty-jobs-state">
              <div className="empty-icon-circle">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.5">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  <line x1="8" y1="11" x2="14" y2="11" />
                </svg>
              </div>
              <h3>No jobs match your selected criteria</h3>
              <p>
                We couldn't find openings matching all your current filters. Try relaxing some options, removing specific skills, or clearing keywords.
              </p>
              <Btn v="primary" onClick={resetAllFilters}>
                Reset All Filters
              </Btn>
            </div>
          )}
        </main>

        {/* ZONE 3: STICKY RIGHT DETAIL PANEL (DESKTOP) & FULL-SCREEN SHEET (MOBILE) */}
        <JobDetailPanel
          job={effectiveSelectedJob}
          loadingList={serverState.loading && !paginatedJobs.length}
          loadingDetail={loadingDetail}
          expiredNoticeJob={expiredNoticeJob}
          similarJobs={similarJobs}
          onSelectSimilar={(sim) => handleSelectJob(sim, { userClicked: true })}
          onApply={handleDetailApply}
          onToggleSave={handleDetailSave}
          onShare={handleDetailShare}
          isApplied={Boolean(
            effectiveSelectedJob &&
            (serverCheckedApplied || apps.some((a) => String(a.jobId) === String(effectiveSelectedJob.id)))
          )}
          isSaved={Boolean(
            effectiveSelectedJob &&
            saved.some((sid) => String(sid) === String(effectiveSelectedJob.id))
          )}
          isLoggedIn={isLoggedIn}
          profile={profile}
          mobileOpen={mobileDetailOpen}
          onMobileBack={handleMobileBack}
        />
      </div>

      {/* MOBILE SLIDE-IN FILTER DRAWER */}
      {mobileDrawerOpen && (
        <div className="mobile-drawer-overlay" onClick={() => setMobileDrawerOpen(false)}>
          <div className="mobile-drawer-panel" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-header">
              <div className="row items-center" style={{ gap: 8 }}>
                <h3>Filters</h3>
                {activeFilterCount > 0 && (
                  <span className="active-count-badge">{activeFilterCount}</span>
                )}
              </div>
              <button
                type="button"
                className="drawer-close-btn"
                onClick={() => setMobileDrawerOpen(false)}
                title="Close drawer"
              >
                ✕
              </button>
            </div>

            <div className="drawer-body">
              {FilterSidebarContent}
            </div>

            <div className="drawer-footer-actions">
              <button
                type="button"
                className="btn-drawer-clear"
                onClick={resetAllFilters}
              >
                Clear All
              </button>
              <button
                type="button"
                className="btn-drawer-apply"
                onClick={() => setMobileDrawerOpen(false)}
              >
                Show {displayedTotal} {displayedTotal === 1 ? 'Job' : 'Jobs'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* APPLY MODAL (OPENED ONLY FROM DETAIL PANEL APPLY ACTIONS) */}
      {applyModalJob && (
        <JobModal
          job={applyModalJob}
          initialStep={1}
          onClose={() => setApplyModalJob(null)}
        />
      )}
    </div>
  )
}

// ============================================================================
// SAVED JOBS PAGE (KEPT INTACT FOR ROUTING COMPATIBILITY)
// ============================================================================
export function SavedJobs() {
  const { jobs, saved, toggleSave } = useOutletContext()
  const [sel, setSel] = useState(null)
  const [searchQ, setSearchQ] = useState('')
  const [modeFilter, setModeFilter] = useState('All')
  const [page, setPage] = useState(1)
  const [saveError, setSaveError] = useState('')
  const PAGE_SIZE = 6

  const savedJobs = jobs.filter((j) => saved.includes(j.id))
  const list = savedJobs.filter((j) => {
    const q = searchQ.trim().toLowerCase()
    if (q && !`${j.title || ''} ${j.company || ''} ${j.loc || ''} ${(j.skills || []).join(' ')}`.toLowerCase().includes(q)) return false
    if (modeFilter !== 'All' && String(j.mode || '').toLowerCase() !== modeFilter.toLowerCase()) return false
    return true
  })
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedList = list.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <>
      <PageHead title="Saved jobs" sub="Jobs and internships you bookmarked to apply later">
        <div className="row wrap" style={{ gap: 8 }}>
          <input
            type="search"
            value={searchQ}
            onChange={(e) => { setSearchQ(e.target.value); setPage(1) }}
            placeholder="Search saved jobs..."
            aria-label="Search saved jobs"
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
          />
          <select
            value={modeFilter}
            onChange={(e) => { setModeFilter(e.target.value); setPage(1) }}
            aria-label="Filter saved jobs by work mode"
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
          >
            <option value="All">All Modes</option>
            <option value="Remote">Remote</option>
            <option value="Hybrid">Hybrid</option>
            <option value="On-site">On-site</option>
          </select>
        </div>
      </PageHead>
      {saveError && <div className="rc-badge bad" role="alert" style={{ marginBottom: 10 }}>{saveError}</div>}
      {savedJobs.length === 0 ? (
        <Empty>You have no saved jobs. Bookmark an opening from Find Jobs to review and apply later.</Empty>
      ) : list.length === 0 ? (
        <Empty>No saved jobs match your current search or filter.</Empty>
      ) : (
        <>
          <div className="grid2">
            {pagedList.map((j) => (
              <Card key={j.id}>
                <div className="row between items-center">
                  <h3 style={{ fontSize: 16 }}>{j.title}</h3>
                  <Status s={j.effectiveStatus || j.status} />
                </div>
                <p className="muted" style={{ margin: '6px 0' }}>
                  <strong>{j.company}</strong> {j.verified && ' · Verified'} · {j.loc} · {j.mode} · {j.pay}
                </p>
                <p style={{ fontSize: 13, marginBottom: 12 }}>Deadline: {j.deadline}</p>
                <div className="row wrap" style={{ gap: 8 }}>
                  <Btn v="sm primary" onClick={() => setSel(j)}>Apply now</Btn>
                  <Btn v="sm" onClick={() => setSel(j)}>View details</Btn>
                  <Btn v="sm" onClick={async () => {
                    setSaveError('')
                    try {
                      await toggleSave(j.id)
                    } catch (err) {
                      setSaveError(err.message || 'Could not update bookmark.')
                    }
                  }}>Remove Bookmark</Btn>
                </div>
              </Card>
            ))}
          </div>
          {totalPages > 1 && (
            <div className="row between items-center" style={{ marginTop: 14, fontSize: 12.5 }}>
              <span className="muted">Page {safePage} of {totalPages} ({list.length} saved)</span>
              <div className="row" style={{ gap: 6 }}>
                <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
              </div>
            </div>
          )}
        </>
      )}
      {sel && <JobModal job={sel} onClose={() => setSel(null)} />}
    </>
  )
}
