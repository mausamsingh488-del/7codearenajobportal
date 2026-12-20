import { useState, useEffect } from 'react'
import { Card, Field, Btn, PageHead, Badge, Stat, Tabs, Toggle, Table } from '../../components/UI.jsx'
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
  const [savedMsg, setSavedMsg] = useState('')
  const [verifying, setVerifying] = useState(false)

  useEffect(() => {
    api
      .getCompany()
      .then((data) => {
        if (data && typeof data === 'object') setCompany((prev) => ({ ...prev, ...data }))
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  const updateCompanyField = (field, value) => {
    setCompany((prev) => ({ ...prev, [field]: value }))
  }

  const handleSave = async () => {
    try {
      const updated = await api.updateCompany(company)
      setCompany((prev) => ({ ...prev, ...updated }))
      setSavedMsg('Company profile updated successfully.')
      setTimeout(() => setSavedMsg(''), 3500)
    } catch (err) {
      setSavedMsg(err.message || 'Sign in as an approved recruiter to save company profile.')
      setTimeout(() => setSavedMsg(''), 4000)
    }
  }

  const handleVerificationSubmit = async () => {
    setVerifying(true)
    try {
      const updated = await api.submitCompanyVerification({
        name: company.name,
        website: company.website,
        hrEmail: company.hrEmail,
        registrationNumber: company.registrationNumber,
        gstin: company.gstin,
        linkedin: company.linkedin,
        documentName: company.verificationDocName,
        notes: company.verificationNotes
      })
      setCompany((prev) => ({ ...prev, ...updated }))
      setSavedMsg('Company verification submitted for admin review.')
      setTimeout(() => setSavedMsg(''), 4000)
    } catch (err) {
      setSavedMsg(err.message || 'Could not submit verification request.')
      setTimeout(() => setSavedMsg(''), 4000)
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

      {savedMsg && (
        <p className="toast" role="status">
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
          <Btn onClick={handleVerificationSubmit} disabled={verifying}>
            {verifying ? 'Submitting...' : 'Submit for Verification'}
          </Btn>
          <Btn v="primary" onClick={handleSave}>
            Save profile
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
  const [members, setMembers] = useState(INITIAL_TEAM_MEMBERS)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('Interviewer')

  const handleInvite = (event) => {
    event.preventDefault()
    if (!email.trim()) return

    setMembers((prev) => [
      ...prev,
      {
        name: email.split('@')[0],
        role,
        email: email.trim(),
        access: role === 'Admin' ? 'Full Workspace' : 'Applicants & Interviews'
      }
    ])
    setEmail('')
  }

  return (
    <>
      <PageHead title="Team Members" sub="Manage recruiters, hiring managers and interview panelists" />

      <Card title="Invite Team Member">
        <form onSubmit={handleInvite} className="form">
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
              <option value="Interviewer">Interviewer</option>
              <option value="Reviewer">Reviewer</option>
            </select>
          </Field>
          <div className="wide row end">
            <Btn v="primary" type="submit">
              Send Invite
            </Btn>
          </div>
        </form>
      </Card>

      <Card title="Active Workspace Members">
        <Table
          cols={['Member', 'Email', 'Role', 'Access']}
          rows={members.map((member) => [
            member.name,
            member.email,
            <Badge key={member.email} tone="info">
              {member.role}
            </Badge>,
            member.access
          ])}
        />
      </Card>
    </>
  )
}

export function Subscription() {
  const [activePlan, setActivePlan] = useState('Growth')

  return (
    <>
      <PageHead title="Subscription & Billing" sub="Manage your 7CodeArena recruiter plan and seat limits" />
      <div className="grid3">
        {SUBSCRIPTION_PLANS.map(([planName, price, description]) => (
          <Card key={planName}>
            <div className="row between">
              <h2>{planName}</h2>
              {activePlan === planName && <Badge tone="ok">Current Plan</Badge>}
            </div>
            <strong style={{ fontSize: 22, color: '#3A0F34' }}>{price}</strong>
            <p className="muted">{description}</p>
            <Btn
              v={activePlan === planName ? '' : 'primary'}
              onClick={() => setActivePlan(planName)}
              disabled={activePlan === planName}
            >
              {activePlan === planName ? 'Active' : `Switch to ${planName}`}
            </Btn>
          </Card>
        ))}
      </div>
    </>
  )
}

export function Settings() {
  const [activeTab, setActiveTab] = useState('Account')

  return (
    <>
      <PageHead title="Settings" sub="Account, security, team and billing" />
      <Card>
        <Tabs items={['Account', 'Security', 'Team', 'Billing']} value={activeTab} onChange={setActiveTab} />

        {activeTab === 'Account' && (
          <div className="form">
            <Field label="Full name">
              <input defaultValue="Talent Team" />
            </Field>
            <Field label="Email">
              <input type="email" defaultValue="hr@7codearena.dev" />
            </Field>
            <Toggle label="Email me about new applicants" on />
            <Toggle label="Weekly summary" />
          </div>
        )}

        {activeTab === 'Security' && (
          <div className="stack">
            <Toggle label="Two-factor authentication" />
            <Toggle label="Candidate data privacy (GDPR) mode" on />
            <Table
              cols={['Device', 'Last active']}
              rows={[
                ['Chrome · Windows', 'Now'],
                ['Safari · iPhone', 'Yesterday']
              ]}
            />
          </div>
        )}

        {activeTab === 'Team' && (
          <Table
            cols={['Member', 'Role', 'Access']}
            rows={[
              ['Talent Team', 'Admin', 'Full'],
              ['Hiring Manager', 'Reviewer', 'Applicants, interviews']
            ]}
          />
        )}

        {activeTab === 'Billing' && (
          <p>
            Plan: <b>Growth</b>. Invoices and payment history appear here.
          </p>
        )}
      </Card>
    </>
  )
}

export function Help() {
  return (
    <>
      <PageHead title="Help and support" sub="Guides, answers and a direct line to our team" />
      <div className="grid3">
        {HELP_GUIDES.map((topic) => (
          <Card key={topic}>
            <h2>{topic}</h2>
            <p className="muted">Step-by-step guide and video tutorial.</p>
            <Btn v="sm">Open guide</Btn>
          </Card>
        ))}
      </div>

      <Card title="Raise a support ticket">
        <div className="form">
          <Field label="Subject">
            <input />
          </Field>
          <Field label="Attachment">
            <input type="file" />
          </Field>
          <Field label="What went wrong?" wide>
            <textarea rows="4" />
          </Field>
        </div>
        <div className="row end">
          <Btn v="primary">Submit ticket</Btn>
        </div>
      </Card>
    </>
  )
}
