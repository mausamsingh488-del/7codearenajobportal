import { useState, useEffect, useMemo } from 'react'
import { Card, Field, Btn, PageHead, Badge, Stat, Tabs, Toggle, Table, Modal } from '../../components/UI.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { api } from '../../utils/api.js'

/* ==========================================================================
   Constants
   ========================================================================== */

const DEFAULT_COMPANY = {
  name: '7CodeArena Technologies Pvt. Ltd.',
  website: 'https://7codearena.dev',
  industry: 'Software / HR Tech',
  size: '51–200',
  about: '',
  hrEmail: 'hr@7codearena.dev',
  office: '',
  status: 'Verified'
}

const INITIAL_TEAM_MEMBERS = [
  { name: 'Talent Team (Primary)', role: 'Admin', email: 'hr@7codearena.dev', access: 'Full Workspace' },
  { name: 'Engineering Panel Lead', role: 'Interviewer', email: 'tech-panel@7codearena.dev', access: 'Applicants & Interviews' },
  { name: 'Campus Coordinator', role: 'Reviewer', email: 'campus@7codearena.dev', access: 'Campus Hub & Assessments' }
]

const SUBSCRIPTION_PLANS = [
  ['Starter', '₹0 / mo', 'Up to 3 active jobs · Basic candidate search'],
  ['Growth', '₹4,999 / mo', 'Unlimited jobs · AI Hiring Assistant · Campus Hub'],
  ['Enterprise', 'Custom', 'Dedicated ATS sync · Proctored IDE · Unlimited seats']
]

const HELP_GUIDES = [
  'Getting started',
  'Posting jobs',
  'Assessments and proctoring',
  'Scheduling interviews',
  'Company verification'
]

const HELP_GUIDE_DETAILS = {
  'Getting started': {
    summary: 'Configure your verified company workspace, invite hiring team members, and navigate the 7CodeArena Command Center.',
    steps: [
      'Complete your organization profile and HR contact email under Company Profile.',
      'Submit Company Verification details so Super Admin can approve live job publishing.',
      'Use Applicants and Hiring Pipeline tabs to track candidates end-to-end.'
    ]
  },
  'Posting jobs': {
    summary: 'Publish structured openings with expiry durations (15/30/45/60 days), salary bands, and optional Battle Arena eligibility codes.',
    steps: [
      'Open Post a Job and complete Basic & Company, Eligibility & Arena, and Compensation steps.',
      'Select an automatic expiry window (30 days default); expired listings hide automatically from seekers.',
      'Renew expired postings anytime in Manage Jobs while keeping prior applications intact.'
    ]
  },
  'Assessments and proctoring': {
    summary: 'Create Coding IDE, Technical MCQ, or Aptitude rounds and export candidate scorecards.',
    steps: [
      'Navigate to Assessments and click Create assessment or pick one of the three test templates.',
      'Set total marks, passing cutoff, negative marking, and completion deadline.',
      'Review proctoring flags in Submissions and export individual scorecards via the PDF button.'
    ]
  },
  'Scheduling interviews': {
    summary: 'Schedule technical or HR rounds from either Applicants or Interviews and track candidate confirmations.',
    steps: [
      'Open Applicants, select a shortlisted candidate, fill in date/time/round, and click Schedule Interview.',
      'Confirmed and reschedule-requested responses from candidates appear automatically in Interviews.',
      'Keep meeting links and round notes updated before the interview starts.'
    ]
  },
  'Company verification': {
    summary: 'Unlock full job publishing and verified trust badges across candidate listings.',
    steps: [
      'Provide your corporate website, official HR email, CIN/LLPIN registration number, and GSTIN.',
      'Attach supporting registration proof and submit for review.',
      'Super Admin approvals notify you in the top bell icon automatically.'
    ]
  }
}

/* ==========================================================================
   Company Profile & Analytics Pages
   ========================================================================== */

export function Company() {
  const [company, setCompany] = useState({
    name: '',
    website: '',
    industry: '',
    size: '',
    about: '',
    hrEmail: '',
    office: '',
    registrationNumber: '',
    gstin: '',
    linkedin: '',
    verificationDocName: '',
    verificationNotes: '',
    status: 'Verification pending'
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [verifying, setVerifying] = useState(false)

  useEffect(() => {
    api
      .getCompany()
      .then((data) => {
        if (data && typeof data === 'object') setCompany((prev) => ({ ...prev, ...data }))
        setErrorMsg('')
      })
      .catch((err) => setErrorMsg(err.message || 'Unable to load company profile.'))
      .finally(() => setLoading(false))
  }, [])

  const updateCompanyField = (field, value) => {
    setCompany((prev) => ({ ...prev, [field]: value }))
  }

  const handleSave = async () => {
    setErrorMsg('')
    setSavedMsg('')
    if (!String(company.name || '').trim() || String(company.name || '').trim().length < 2) {
      setErrorMsg('Company name must be at least 2 characters.')
      return
    }
    setSaving(true)
    try {
      const updated = await api.updateCompany({
        name: String(company.name || '').trim(),
        website: String(company.website || '').trim(),
        industry: String(company.industry || '').trim(),
        size: String(company.size || '').trim(),
        about: String(company.about || '').trim(),
        hrEmail: String(company.hrEmail || '').trim(),
        office: String(company.office || '').trim(),
        registrationNumber: String(company.registrationNumber || '').trim(),
        gstin: String(company.gstin || '').trim(),
        linkedin: String(company.linkedin || '').trim()
      })
      setCompany((prev) => ({ ...prev, ...updated }))
      setSavedMsg('Company profile updated successfully.')
      setTimeout(() => setSavedMsg(''), 3500)
    } catch (err) {
      setErrorMsg(err.message || 'Sign in as an approved recruiter to save company profile.')
    } finally {
      setSaving(false)
    }
  }

  const handleVerificationSubmit = async () => {
    setErrorMsg('')
    setSavedMsg('')
    if (!String(company.name || '').trim() || String(company.name || '').trim().length < 2) {
      setErrorMsg('Company name is required before submitting for verification.')
      return
    }
    setVerifying(true)
    try {
      const updated = await api.submitCompanyVerification({
        name: String(company.name || '').trim(),
        website: String(company.website || '').trim(),
        hrEmail: String(company.hrEmail || '').trim(),
        registrationNumber: String(company.registrationNumber || '').trim(),
        gstin: String(company.gstin || '').trim(),
        linkedin: String(company.linkedin || '').trim(),
        documentName: company.verificationDocName,
        notes: company.verificationNotes
      })
      setCompany((prev) => ({ ...prev, ...updated }))
      setSavedMsg('Company verification submitted for admin review.')
      setTimeout(() => setSavedMsg(''), 4000)
    } catch (err) {
      setErrorMsg(err.message || 'Could not submit verification request.')
    } finally {
      setVerifying(false)
    }
  }

  return (
    <>
      <PageHead title="Company profile" sub="Manage employer branding and company verification status">
        <Badge tone={company.status === 'Verified' ? 'ok' : company.status === 'Rejected' ? 'bad' : 'warn'}>
          {company.status || 'Verification pending'}
        </Badge>
      </PageHead>

      {errorMsg && (
        <p className="auth-alert bad" role="alert" style={{ marginBottom: 12 }}>
          {errorMsg}
        </p>
      )}
      {savedMsg && (
        <p className="toast" role="status" style={{ marginBottom: 12 }}>
          {savedMsg}
        </p>
      )}

      {loading && <Card><p className="muted">Loading company workspace...</p></Card>}

      <Card title="Brand and culture">
        <div className="form">
          <Field label="Company name">
            <input
              value={company.name || ''}
              onChange={(event) => updateCompanyField('name', event.target.value)}
            />
          </Field>
          <Field label="Website">
            <input
              value={company.website || ''}
              onChange={(event) => updateCompanyField('website', event.target.value)}
            />
          </Field>
          <Field label="Industry">
            <input
              value={company.industry || ''}
              onChange={(event) => updateCompanyField('industry', event.target.value)}
            />
          </Field>
          <Field label="Company size">
            <input
              value={company.size || ''}
              onChange={(event) => updateCompanyField('size', event.target.value)}
            />
          </Field>
          <Field label="About the company" wide>
            <textarea
              rows="4"
              value={company.about || ''}
              onChange={(event) => updateCompanyField('about', event.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card title="Contact and verification">
        <div className="form">
          <Field label="HR contact email">
            <input
              type="email"
              value={company.hrEmail || ''}
              onChange={(event) => updateCompanyField('hrEmail', event.target.value)}
            />
          </Field>
          <Field label="Registered office">
            <input
              value={company.office || ''}
              onChange={(event) => updateCompanyField('office', event.target.value)}
            />
          </Field>
          <Field label="CIN / Registration ID">
            <input
              value={company.registrationNumber || ''}
              onChange={(event) => updateCompanyField('registrationNumber', event.target.value)}
              placeholder="e.g. U72900KA2023PTC..."
            />
          </Field>
          <Field label="GSTIN / Tax ID">
            <input
              value={company.gstin || ''}
              onChange={(event) => updateCompanyField('gstin', event.target.value)}
              placeholder="Optional business tax identifier"
            />
          </Field>
          <Field label="Official LinkedIn URL">
            <input
              value={company.linkedin || ''}
              onChange={(event) => updateCompanyField('linkedin', event.target.value)}
              placeholder="https://linkedin.com/company/..."
            />
          </Field>
          <Field label="Verification certificate / document">
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) updateCompanyField('verificationDocName', file.name)
              }}
            />
            {company.verificationDocName && (
              <span className="muted" style={{ fontSize: 12 }}>Selected: {company.verificationDocName}</span>
            )}
          </Field>
          <Field label="Verification notes" wide>
            <input
              value={company.verificationNotes || ''}
              onChange={(event) => updateCompanyField('verificationNotes', event.target.value)}
              placeholder="Add recruiter contact or business verification notes..."
            />
          </Field>
        </div>
        <div className="row end" style={{ gap: 8 }}>
          <Btn onClick={handleVerificationSubmit} disabled={verifying || saving}>
            {verifying ? 'Submitting...' : 'Submit for Verification'}
          </Btn>
          <Btn v="primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save profile'}
          </Btn>
        </div>
      </Card>
    </>
  )
}

export function Analytics() {
  const [overview, setOverview] = useState(null)

  useEffect(() => {
    api
      .getRecruiterOverview()
      .then(setOverview)
      .catch(() => {})
  }, [])

  const kpis = overview?.kpis || {
    totalApplicants: 0,
    shortlisted: 0,
    interviewsScheduled: 0,
    activeJobs: 0
  }
  const topJobs = overview?.jobPerformance?.topJobs || []
  const funnel = overview?.funnel || []

  return (
    <>
      <PageHead title="Analytics & Reports" sub="Live funnel efficiency and sourcing performance from your database">
        <Btn onClick={() => window.print()}>Print Report</Btn>
      </PageHead>

      <div className="grid4">
        <Stat label="Candidates in Pool" value={kpis.totalApplicants} note="Live database" />
        <Stat
          label="Shortlisted"
          value={kpis.shortlisted}
          note={kpis.totalApplicants ? `${Math.round((kpis.shortlisted / kpis.totalApplicants) * 100)}% of candidates` : '0%'}
          tone="ok"
        />
        <Stat label="Interviews Scheduled" value={kpis.interviewsScheduled} note="Upcoming rounds" />
        <Stat label="Active Requisitions" value={kpis.activeJobs} note={`${kpis.totalJobs || 0} total jobs`} tone="ok" />
      </div>

      <div className="grid2">
        <Card title="Stage conversion breakdown">
          <div className="bars">
            {(funnel.length ? funnel : [{ stage: 'Applied', conversionRate: 0 }]).map((stageItem) => (
              <div key={stageItem.stage}>
                <i
                  style={{
                    height: `${Math.max(stageItem.conversionRate || 0, 6)}%`,
                    background: '#3A0F34'
                  }}
                />
                <span>{stageItem.stage}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Top performing jobs">
          <Table
            cols={['Role', 'Status', 'Applicants', 'Views']}
            rows={topJobs.map((job) => [job.title, job.status, job.apps, job.views || '—'])}
          />
        </Card>
      </div>
    </>
  )
}

/* ==========================================================================
   Team, Billing, Settings & Help Pages
   ========================================================================== */

export function TeamMembers() {
  const [members, setMembers] = useState([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('Interviewer')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('All')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 6
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const loadTeam = () => {
    setLoading(true)
    setError('')
    api.getCompanyTeam()
      .then((res) => setMembers(res?.members || []))
      .catch((err) => setError(err.message || 'Could not load workspace team members.'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadTeam()
  }, [])

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return members.filter((m) => {
      const matchesRole = roleFilter === 'All' || String(m.role || '').toLowerCase() === roleFilter.toLowerCase()
      const matchesQ = !q || `${m.name || ''} ${m.email || ''} ${m.role || ''}`.toLowerCase().includes(q)
      return matchesRole && matchesQ
    })
  }, [members, search, roleFilter])

  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedMembers = filteredMembers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  useEffect(() => { setPage(1) }, [search, roleFilter])

  const handleInvite = async (event) => {
    event.preventDefault()
    if (!email.trim()) return
    setSaving(true)
    setError('')
    try {
      const res = await api.inviteTeamMember({
        name: name.trim() || email.trim().split('@')[0],
        email: email.trim(),
        role
      })
      if (res?.member) setMembers((prev) => [res.member, ...prev])
      setName('')
      setEmail('')
      setNotice('Team member invited and saved.')
      setTimeout(() => setNotice(''), 3500)
    } catch (err) {
      setError(err.message || 'Could not invite team member.')
    } finally {
      setSaving(false)
    }
  }

  const handleRoleChange = async (member, nextRole) => {
    const id = member.id ?? member._id
    setError('')
    try {
      const res = await api.updateTeamMember(id, { role: nextRole })
      if (res?.member) {
        setMembers((prev) => prev.map((m) => ((m.id ?? m._id) === id ? res.member : m)))
      }
      setNotice(`Updated ${member.name}'s role to ${nextRole}.`)
      setTimeout(() => setNotice(''), 3000)
    } catch (err) {
      setError(err.message || 'Failed to update member role.')
    }
  }

  const handleRemove = async (member) => {
    if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(`Remove ${member.email} from team?`)) {
      return
    }
    const id = member.id ?? member._id
    setError('')
    try {
      await api.deleteTeamMember(id)
      setMembers((prev) => prev.filter((m) => (m.id ?? m._id) !== id))
      setNotice(`Removed ${member.email} from team.`)
      setTimeout(() => setNotice(''), 3000)
    } catch (err) {
      setError(err.message || 'Failed to remove team member.')
    }
  }

  return (
    <>
      <PageHead title="Team Members" sub="Manage recruiters, hiring managers and interview panelists">
        <div className="row wrap" style={{ gap: 8 }}>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team member..."
            aria-label="Search team members"
          />
          <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter team by role">
            <option value="All">All Roles</option>
            <option value="Admin">Admin</option>
            <option value="Recruiter">Recruiter</option>
            <option value="Interviewer">Interviewer</option>
            <option value="Reviewer">Reviewer</option>
          </select>
        </div>
      </PageHead>
      {notice && <p className="toast" role="status" style={{ marginBottom: 12 }}>{notice}</p>}
      {error && <p className="auth-alert bad" role="alert" style={{ marginBottom: 12 }}>{error}</p>}

      <Card title="Invite Team Member">
        <form onSubmit={handleInvite} className="form">
          <Field label="Member Name">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g., Riya Sharma"
            />
          </Field>
          <Field label="Work Email">
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="colleague@company.com"
              required
            />
          </Field>
          <Field label="Workspace Role">
            <select value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="Admin">Admin</option>
              <option value="Recruiter">Recruiter</option>
              <option value="Interviewer">Interviewer</option>
              <option value="Reviewer">Reviewer</option>
            </select>
          </Field>
          <div className="wide row end">
            <Btn v="primary" type="submit" disabled={saving}>
              {saving ? 'Inviting...' : 'Send Invite'}
            </Btn>
          </div>
        </form>
      </Card>

      <Card title={`Active Workspace Members (${filteredMembers.length})`}>
        {loading ? (
          <p className="muted">Loading team members...</p>
        ) : pagedMembers.length === 0 ? (
          <p className="empty">No workspace team members match this filter.</p>
        ) : (
          <>
            <Table
              cols={['Member', 'Email', 'Role', 'Status / Access', 'Actions']}
              rows={pagedMembers.map((member) => {
                const id = member.id ?? member._id
                return [
                  member.name,
                  member.email,
                  <select
                    key={`role-${id}`}
                    aria-label={`Role for ${member.email}`}
                    value={member.role || 'Reviewer'}
                    onChange={(e) => handleRoleChange(member, e.target.value)}
                    style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid #D0D5DD', fontSize: 12 }}
                  >
                    <option value="Admin">Admin</option>
                    <option value="Recruiter">Recruiter</option>
                    <option value="Interviewer">Interviewer</option>
                    <option value="Reviewer">Reviewer</option>
                  </select>,
                  <span key={`acc-${id}`} style={{ fontSize: 12 }}>
                    <Badge tone={member.inviteStatus === 'Active' ? 'ok' : 'info'}>{member.inviteStatus || 'Pending'}</Badge>{' '}
                    <span className="muted">{member.access || 'Applicants & Jobs'}</span>
                  </span>,
                  <Btn key={`rm-${id}`} v="sm danger" onClick={() => handleRemove(member)}>
                    Remove
                  </Btn>
                ]
              })}
            />
            {totalPages > 1 && (
              <div className="row between" style={{ marginTop: 12 }}>
                <span className="muted" style={{ fontSize: 12 }}>Page {safePage} of {totalPages} ({filteredMembers.length} total)</span>
                <div className="row" style={{ gap: 6 }}>
                  <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                  <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                </div>
              </div>
            )}
          </>
        )}
      </Card>
    </>
  )
}

export function Subscription() {
  const { isAdmin, isSuperAdmin } = useAuth()
  const canManagePlans = Boolean(isAdmin || isSuperAdmin)
  const [activePlan, setActivePlan] = useState('Starter')
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    api.getCompanySubscription()
      .then((res) => {
        if (res?.subscription?.plan) setActivePlan(res.subscription.plan)
      })
      .catch((err) => setError(err.message || 'Could not load subscription status.'))
      .finally(() => setLoading(false))
  }, [])

  const handlePlanChange = async (planName) => {
    if (!canManagePlans) return
    setUpdating(true)
    setError('')
    try {
      const res = await api.updateCompanySubscription({ plan: planName })
      setActivePlan(res?.subscription?.plan || planName)
      setNotice(`Subscription updated to "${planName}".`)
      setTimeout(() => setNotice(''), 3500)
    } catch (err) {
      setError(err.message || 'Could not update subscription plan.')
    } finally {
      setUpdating(false)
    }
  }

  return (
    <>
      <PageHead title="Subscription & Billing" sub="View your 7CodeArena recruiter plan and seat limits">
        <Badge tone="info">{canManagePlans ? 'Admin Billing Control' : 'Read-Only · Payment Gateway Coming Soon'}</Badge>
      </PageHead>

      {notice && <p className="toast" role="status" style={{ marginBottom: 12 }}>{notice}</p>}
      {error && <p className="auth-alert bad" role="alert" style={{ marginBottom: 12 }}>{error}</p>}

      {!canManagePlans && (
        <p className="toast" style={{ marginBottom: 14, background: '#F8FAFC', borderColor: '#D0D5DD', color: '#344054' }}>
          Self-serve billing checkout is coming soon. Please contact a Seven Code Arena Administrator to upgrade or change your workspace plan.
        </p>
      )}

      {loading ? (
        <Card><p className="muted">Loading subscription plan...</p></Card>
      ) : (
        <div className="grid3">
          {SUBSCRIPTION_PLANS.map(([planName, price, description]) => {
            const isCurrent = activePlan === planName
            return (
              <Card key={planName}>
                <div className="row between">
                  <h2>{planName}</h2>
                  {isCurrent && <Badge tone="ok">Current Plan</Badge>}
                </div>
                <strong style={{ fontSize: 22, color: '#3A0F34' }}>{price}</strong>
                <p className="muted">{description}</p>
                {isCurrent ? (
                  <Btn disabled>Active</Btn>
                ) : canManagePlans ? (
                  <Btn v="primary" disabled={updating} onClick={() => handlePlanChange(planName)}>
                    {updating ? 'Updating...' : `Switch to ${planName}`}
                  </Btn>
                ) : (
                  <Btn disabled title="Payment gateway integration coming soon — managed by Admins">
                    Admin Managed · Coming Soon
                  </Btn>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}

export function Settings() {
  const [activeTab, setActiveTab] = useState('Account')
  const [settings, setSettings] = useState({
    workspaceName: 'Talent Team',
    defaultExpiryDays: 30,
    autoShortlistThreshold: 75,
    notifyOnApply: true,
    notifyOnExpiry: true
  })
  const [prefs, setPrefs] = useState({ emailAlerts: true, inAppUpdates: true })
  const [team, setTeam] = useState([])
  const [subscription, setSubscription] = useState({ plan: 'Starter', status: 'Active' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    Promise.allSettled([
      api.getCompanySettings(),
      api.getPreferences(),
      api.getCompanyTeam(),
      api.getCompanySubscription()
    ]).then(([sRes, pRes, tRes, subRes]) => {
      if (sRes.status === 'fulfilled' && sRes.value?.settings) {
        setSettings((prev) => ({ ...prev, ...sRes.value.settings }))
      }
      if (pRes.status === 'fulfilled' && pRes.value?.preferences) {
        setPrefs((prev) => ({ ...prev, ...pRes.value.preferences }))
      }
      if (tRes.status === 'fulfilled' && Array.isArray(tRes.value?.members)) {
        setTeam(tRes.value.members)
      }
      if (subRes.status === 'fulfilled' && subRes.value?.subscription) {
        setSubscription(subRes.value.subscription)
      }
    }).finally(() => setLoading(false))
  }, [])

  const handleSaveAccount = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await Promise.all([
        api.updateCompanySettings({
          workspaceName: settings.workspaceName,
          defaultExpiryDays: Number(settings.defaultExpiryDays),
          autoShortlistThreshold: Number(settings.autoShortlistThreshold),
          notifyOnApply: Boolean(settings.notifyOnApply),
          notifyOnExpiry: Boolean(settings.notifyOnExpiry)
        }),
        api.updatePreferences({
          emailAlerts: Boolean(prefs.emailAlerts),
          inAppUpdates: Boolean(prefs.inAppUpdates)
        })
      ])
      setNotice('Workspace settings and notification preferences saved.')
      setTimeout(() => setNotice(''), 3500)
    } catch (err) {
      setError(err.message || 'Could not save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHead title="Settings" sub="Workspace preferences, security status, team & subscription" />
      {notice && <p className="toast" role="status" style={{ marginBottom: 12 }}>{notice}</p>}
      {error && <p className="auth-alert bad" role="alert" style={{ marginBottom: 12 }}>{error}</p>}
      <Card>
        <Tabs items={['Account', 'Security', 'Team', 'Billing']} value={activeTab} onChange={setActiveTab} />

        {loading ? (
          <p className="muted" style={{ padding: 12 }}>Loading workspace settings...</p>
        ) : (
          <>
            {activeTab === 'Account' && (
              <form onSubmit={handleSaveAccount} className="form">
                <Field label="Workspace Display Name">
                  <input
                    value={settings.workspaceName || ''}
                    onChange={(e) => setSettings({ ...settings, workspaceName: e.target.value })}
                    required
                  />
                </Field>
                <Field label="Default Job Expiry (Days)">
                  <select
                    value={settings.defaultExpiryDays || 30}
                    onChange={(e) => setSettings({ ...settings, defaultExpiryDays: Number(e.target.value) })}
                  >
                    <option value={15}>15 Days</option>
                    <option value={30}>30 Days</option>
                    <option value={45}>45 Days</option>
                    <option value={60}>60 Days</option>
                  </select>
                </Field>
                <Field label="Auto-Shortlist AI Score Threshold (%)">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settings.autoShortlistThreshold ?? 75}
                    onChange={(e) => setSettings({ ...settings, autoShortlistThreshold: Number(e.target.value) })}
                  />
                </Field>
                <div className="wide stack" style={{ gap: 8 }}>
                  <Toggle
                    label="Notify me when new candidates apply"
                    checked={Boolean(settings.notifyOnApply)}
                    onChange={(val) => setSettings({ ...settings, notifyOnApply: val })}
                  />
                  <Toggle
                    label="Notify me before active job postings expire"
                    checked={Boolean(settings.notifyOnExpiry)}
                    onChange={(val) => setSettings({ ...settings, notifyOnExpiry: val })}
                  />
                  <Toggle
                    label="Enable email job/applicant alerts (Coming Soon — In-app active)"
                    checked={Boolean(prefs.emailAlerts)}
                    onChange={(val) => setPrefs({ ...prefs, emailAlerts: val })}
                  />
                </div>
                <div className="wide row end">
                  <Btn type="submit" v="primary" disabled={saving}>
                    {saving ? 'Saving...' : 'Save Settings'}
                  </Btn>
                </div>
              </form>
            )}

            {activeTab === 'Security' && (
              <div className="stack" style={{ gap: 12 }}>
                <Badge tone="info">Protected by Firebase Auth &amp; Server RBAC</Badge>
                <Toggle label="Two-factor authentication (Coming Soon)" on={false} disabled />
                <Toggle label="Aadhaar PII AES-256-GCM Masking & RBAC Isolation" checked onChange={() => {}} disabled />
                <p className="muted" style={{ fontSize: 12.5 }}>
                  Active device session audit history is coming soon. All recruiter &amp; admin mutations are recorded in Platform Audit Logs.
                </p>
              </div>
            )}

            {activeTab === 'Team' && (
              team.length === 0 ? (
                <p className="empty">No team members configured yet. Add members from the Team Members page.</p>
              ) : (
                <Table
                  cols={['Member', 'Email', 'Role', 'Access']}
                  rows={team.map((m) => [m.name, m.email, m.role, m.access || m.inviteStatus || 'Active'])}
                />
              )
            )}

            {activeTab === 'Billing' && (
              <div className="stack" style={{ gap: 8 }}>
                <p>
                  Current Plan: <b>{subscription.plan || 'Starter'}</b> ({subscription.status || 'Active'}).
                </p>
                <p className="muted" style={{ fontSize: 12.5 }}>
                  Online invoices &amp; self-serve payment gateway integration are coming soon.
                </p>
              </div>
            )}
          </>
        )}
      </Card>
    </>
  )
}

export function Help() {
  const [activeGuide, setActiveGuide] = useState(null)
  const [tickets, setTickets] = useState([])
  const [loadingTickets, setLoadingTickets] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [toast, setToast] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [form, setForm] = useState({
    category: 'Workspace & Hiring',
    subject: '',
    attachmentName: '',
    desc: ''
  })

  useEffect(() => {
    api.getTickets()
      .then((list) => {
        if (Array.isArray(list)) setTickets(list)
      })
      .catch(() => {})
      .finally(() => setLoadingTickets(false))
  }, [])

  const handleSubmitTicket = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setToast('')

    const subject = form.subject.trim()
    const desc = form.desc.trim()
    if (subject.length < 3) {
      setErrorMsg('Please enter a ticket subject of at least 3 characters.')
      return
    }
    if (desc.length < 10) {
      setErrorMsg('Please describe what happened (at least 10 characters).')
      return
    }

    setSubmitting(true)
    try {
      const created = await api.createTicket({
        category: form.category,
        subject,
        desc,
        details: form.attachmentName ? `${desc}\nAttachment: ${form.attachmentName}` : desc
      })
      setTickets((prev) => [created, ...prev])
      setForm({ category: 'Workspace & Hiring', subject: '', attachmentName: '', desc: '' })
      setToast(`Support ticket ${created.id || ''} submitted successfully.`)
      setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setErrorMsg(err.message || 'Could not submit support ticket right now.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHead title="Help and support" sub="Guides, answers and a direct line to our team" />
      {toast && <p className="toast" role="status" style={{ marginBottom: 12 }}>{toast}</p>}
      {errorMsg && <p className="auth-alert bad" role="alert" style={{ marginBottom: 12 }}>{errorMsg}</p>}

      <div className="grid3">
        {HELP_GUIDES.map((topic) => (
          <Card key={topic}>
            <h2>{topic}</h2>
            <p className="muted">Step-by-step recruiter guide &amp; operational checklist.</p>
            <Btn v="sm" onClick={() => setActiveGuide(topic)}>Open guide</Btn>
          </Card>
        ))}
      </div>

      <Card title="Raise a support ticket">
        <form onSubmit={handleSubmitTicket} noValidate>
          <div className="form">
            <Field label="Category">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="Workspace & Hiring">Workspace &amp; Hiring</option>
                <option value="Job Posting & Expiry">Job Posting &amp; Expiry</option>
                <option value="Company Verification">Company Verification</option>
                <option value="Assessments & Interviews">Assessments &amp; Interviews</option>
                <option value="Billing & Account">Billing &amp; Account</option>
              </select>
            </Field>
            <Field label="Subject">
              <input
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                placeholder="Briefly summarize your issue"
                required
              />
            </Field>
            <Field label="Attachment (optional)">
              <input
                type="file"
                onChange={(e) => setForm({ ...form, attachmentName: e.target.files?.[0]?.name || '' })}
              />
            </Field>
            <Field label="What went wrong?" wide>
              <textarea
                rows="4"
                value={form.desc}
                onChange={(e) => setForm({ ...form, desc: e.target.value })}
                placeholder="Include job ID, candidate email, or steps to reproduce..."
                required
              />
            </Field>
          </div>
          <div className="row end" style={{ marginTop: 12 }}>
            <Btn v="primary" type="submit" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit ticket'}
            </Btn>
          </div>
        </form>
      </Card>

      <Card title="Your Support Tickets">
        {loadingTickets ? (
          <p className="muted">Loading submitted tickets...</p>
        ) : tickets.length === 0 ? (
          <p className="muted">No support tickets raised yet.</p>
        ) : (
          <div className="stack" style={{ gap: 8 }}>
            {tickets.map((t) => (
              <div className="li" key={t.id || t.subject}>
                <div className="grow">
                  <b>{t.subject}</b>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {t.id} · {t.category} · {t.date || 'Recent'}
                  </div>
                  {(t.desc || t.details) && (
                    <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{t.desc || t.details}</div>
                  )}
                </div>
                <Badge tone={t.status === 'Resolved' ? 'ok' : 'info'}>{t.status || 'Open'}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      {activeGuide && (
        <Modal title={activeGuide} onClose={() => setActiveGuide(null)}>
          <div className="stack" style={{ gap: 12 }}>
            <p className="muted">{HELP_GUIDE_DETAILS[activeGuide]?.summary}</p>
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
              {(HELP_GUIDE_DETAILS[activeGuide]?.steps || []).map((stepText) => (
                <li key={stepText}>{stepText}</li>
              ))}
            </ul>
            <div className="row end">
              <Btn v="primary" onClick={() => setActiveGuide(null)}>Close guide</Btn>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
