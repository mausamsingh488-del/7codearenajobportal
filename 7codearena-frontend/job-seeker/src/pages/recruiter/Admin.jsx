import { useState } from 'react'
import { Card, Field, Btn, PageHead, Badge, Stat, Tabs, Toggle, Table } from '../../components/ui.jsx'
export function Company() {
  return (<>
    <PageHead title="Company profile" sub="What candidates see before they apply"><Badge tone="warn">Verification pending</Badge></PageHead>
    <Card title="Brand and culture"><div className="form">
      <Field label="Company name"><input defaultValue="Your Company Pvt. Ltd." /></Field><Field label="Website"><input defaultValue="https://example.com" /></Field>
      <Field label="Industry"><input defaultValue="Software" /></Field><Field label="Company size"><input defaultValue="51–200" /></Field>
      <Field label="About the company" wide><textarea rows="4" /></Field></div></Card>
    <Card title="Contact and verification"><div className="form">
      <Field label="HR contact email"><input type="email" /></Field><Field label="Registered office"><input /></Field>
      <Field label="Verification documents" wide><input type="file" /></Field></div><div className="row end"><Btn v="primary">Save profile</Btn></div></Card>
  </>)
}
export function Analytics() {
  const m = [['Jan', 40], ['Feb', 55], ['Mar', 48], ['Apr', 70], ['May', 64], ['Jun', 88]]
  return (<>
    <PageHead title="Analytics" sub="Funnel efficiency and sourcing results"><Btn>Export Excel</Btn><Btn v="primary">Export PDF</Btn></PageHead>
    <div className="grid4"><Stat label="Applications" value="1,248" note="Total" /><Stat label="Shortlisted" value="64" note="5.1% of applicants" tone="ok" /><Stat label="Interviews" value="38" note="Completed" /><Stat label="Avg. time to hire" value="21 days" note="−3 days vs last quarter" tone="ok" /></div>
    <div className="grid2">
      <Card title="Applications per month"><div className="bars">{m.map(([k, v]) => <div key={k}><i style={{ height: v + '%' }} /><span>{k}</span></div>)}</div></Card>
      <Card title="Source attribution"><Table cols={['Source', 'Applicants', 'Hired']} rows={[['Campus drives', 610, 18], ['Direct', 402, 9], ['Job portal', 236, 5]]} /></Card>
    </div>
  </>)
}
export function Settings() {
  const [tab, setTab] = useState('Account')
  return (<>
    <PageHead title="Settings" sub="Account, security, team and billing" />
    <Card><Tabs items={['Account', 'Security', 'Team', 'Billing']} value={tab} onChange={setTab} />
      {tab === 'Account' && <div className="form"><Field label="Full name"><input defaultValue="Recruiter HR" /></Field><Field label="Email"><input type="email" defaultValue="hr@example.com" /></Field><Toggle label="Email me about new applicants" on /><Toggle label="Weekly summary" /></div>}
      {tab === 'Security' && <div className="stack"><Toggle label="Two-factor authentication" /><Toggle label="Candidate data privacy (GDPR) mode" on /><Table cols={['Device', 'Last active']} rows={[['Chrome · Windows', 'Now'], ['Safari · iPhone', 'Yesterday']]} /></div>}
      {tab === 'Team' && <Table cols={['Member', 'Role', 'Access']} rows={[['Recruiter HR', 'Admin', 'Full'], ['Hiring Manager', 'Reviewer', 'Applicants, interviews']]} />}
      {tab === 'Billing' && <p>Plan: <b>Growth</b>. Invoices and payment history appear here.</p>}
    </Card>
  </>)
}
export function Help() {
  const g = ['Getting started', 'Posting jobs', 'Assessments and proctoring', 'Scheduling interviews', 'Company verification']
  return (<>
    <PageHead title="Help and support" sub="Guides, answers and a direct line to our team" />
    <div className="grid3">{g.map((t) => <Card key={t}><h2>{t}</h2><p className="muted">Step-by-step guide and video tutorial.</p><Btn v="sm">Open guide</Btn></Card>)}</div>
    <Card title="Raise a support ticket"><div className="form"><Field label="Subject"><input /></Field><Field label="Attachment"><input type="file" /></Field><Field label="What went wrong?" wide><textarea rows="4" /></Field></div><div className="row end"><Btn v="primary">Submit ticket</Btn></div></Card>
  </>)
}
