import { useState } from 'react'
import { Card, PageHead, Progress, Tabs, Toggle, Field, Btn, Status, Table } from '../components/ui.jsx'
export function Guidance() {
  const [done, setDone] = useState([0])
  const M = ['Complete your profile', 'Add 2 projects', 'Practice 10 interview questions', 'Apply to 5 roles']
  return (<>
    <PageHead title="Career guidance" sub="Tips based on the profile you have shared" />
    <div className="grid2">
      <Card title="Skill-gap map">{[['React', 90], ['SQL', 60], ['TypeScript', 25]].map(([s, v]) => <div key={s} className="stack"><span>{s}</span><Progress value={v} label={s + ' level'} /></div>)}
        <p className="muted">Why these? Roles you viewed ask for them. Wrong info? Correct your skills in My Profile.</p></Card>
      <Card title="Your roadmap">{M.map((m, i) => <label className="toggle" key={m}><span>{m}</span><input type="checkbox" checked={done.includes(i)} onChange={() => setDone(done.includes(i) ? done.filter((x) => x !== i) : [...done, i])} /></label>)}<Progress value={(done.length / M.length) * 100} label="Roadmap progress" /></Card>
    </div>
    <Card title="Preparation tools"><div className="row wrap"><Btn>Role-based interview questions</Btn><Btn>Resume tips</Btn><Btn>Aptitude practice</Btn></div><p className="muted">Recommendations are suggestions only. They never decide hiring or guarantee selection.</p></Card>
  </>)
}
export function Settings() {
  const [tab, setTab] = useState('Account')
  return (<>
    <PageHead title="Settings" sub="Account, privacy and preferences" />
    <Card><Tabs items={['Account', 'Privacy & security', 'Preferences']} value={tab} onChange={setTab} />
      {tab === 'Account' && <div className="form"><Field label="Name"><input defaultValue="Aarav Mehta" /></Field><Field label="Email"><input type="email" defaultValue="aarav@example.com" /></Field><Field label="Mobile"><input defaultValue="+91 98765 43210" /></Field><div className="wide row end"><Btn>Change password</Btn><Btn v="danger">Request account deletion</Btn></div></div>}
      {tab === 'Privacy & security' && <div className="stack"><Toggle label="Show my profile to recruiters" on /><Toggle label="Allow recruiters to contact me" on /><Toggle label="Two-factor authentication" /><Table cols={['Device', 'Last active']} rows={[['Chrome · Windows', 'Now'], ['Safari · iPhone', 'Yesterday']]} /><Btn>Sign out of other devices</Btn></div>}
      {tab === 'Preferences' && <div className="stack"><Toggle label="Email alerts" on /><Toggle label="In-app alerts" on /><Toggle label="Push notifications" /><Field label="Preferred roles"><input defaultValue="Frontend, Full stack" /></Field></div>}</Card>
  </>)
}
export function Help() {
  const F = [['How do I apply for a job?', 'Open a job, choose Apply now, confirm your resume and submit.'], ['Why is my assessment locked?', 'It opens when the employer assigns it. Check the deadline in Assessments.'], ['Who can see my documents?', 'Only employers you apply to, and only with your consent.']]
  return (<>
    <PageHead title="Help and support" sub="Guides, answers and support tickets" />
    <Card title="Frequently asked questions">{F.map(([q, a]) => <details key={q}><summary>{q}</summary><p className="muted">{a}</p></details>)}</Card>
    <div className="grid2">
      <Card title="Raise a ticket"><div className="form one"><Field label="Category"><select><option>Applications</option><option>Assessments</option><option>Account</option></select></Field><Field label="Subject"><input /></Field><Field label="Related application or assessment ID"><input placeholder="e.g. APP-1001" /></Field><Field label="Details"><textarea rows="3" /></Field><Btn v="primary">Submit ticket</Btn></div></Card>
      <Card title="Ticket history"><Table cols={['Ticket', 'Subject', 'Status']} rows={[['TK-201', 'Cannot upload resume', <Status s="Resolved" />], ['TK-208', 'Assessment timer issue', <Status s="In Progress" />]]} /></Card>
    </div>
  </>)
}
