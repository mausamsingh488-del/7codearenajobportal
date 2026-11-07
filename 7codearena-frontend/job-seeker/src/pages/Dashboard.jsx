import { Link, useOutletContext } from 'react-router-dom'
import { Card, Status, Progress, Btn, Icon } from '../components/ui.jsx'
export default function Dashboard() {
  const { jobs, apps, saved, toggleSave } = useOutletContext()
  const today = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const cards = [['Profile views', 24], ['Jobs applied', apps.length], ['Shortlisted', apps.filter((a) => a.status === 'Shortlisted').length], ['Assessments pending', 2], ['Interviews scheduled', 1], ['Certificates earned', 3]]
  const job = (id) => jobs.find((j) => j.id === id)
  return (<>
    <section className="hero">
      <div><p className="muted">{today}</p><h1>Good morning, Aarav</h1><p>Your profile is 72% complete. Add two projects to unlock better job matches.</p>
        <div className="row wrap" style={{ marginTop: 14 }}><Link className="btn primary" to="/profile">Complete profile</Link><Link className="btn" to="/documents">Upload resume</Link><Link className="btn" to="/jobs">Explore jobs</Link><Link className="btn" to="/assessments">Continue assessment</Link></div></div>
      <div className="ring"><b>72%</b><Progress value={72} label="Profile completion" /></div>
    </section>
    <div className="grid6">{cards.map(([l, v]) => <div className="card stat" key={l}><span className="muted">{l}</span><strong>{v}</strong></div>)}</div>
    <Card title="Recommended jobs" action={<Link to="/jobs" className="link">See all jobs</Link>}>
      <div className="grid3">{jobs.filter((j) => j.status !== 'Closed').slice(0, 3).map((j) => (
        <article className="job" key={j.id}><h3>{j.title}</h3><p className="muted">{j.company} · {j.loc} · {j.mode}</p><p><b>{j.pay}</b> · {j.type}</p><p className="why">{j.why}</p>
          <div className="row wrap"><Link className="btn sm" to="/jobs">View details</Link><Btn v="sm" onClick={() => toggleSave(j.id)}>{saved.includes(j.id) ? 'Saved' : 'Save job'}</Btn></div></article>))}</div>
    </Card>
    <div className="grid2">
      <Card title="Application activity" action={<Link to="/applications" className="link">All applications</Link>}>
        {apps.slice(0, 3).map((a) => <div className="li" key={a.id}><div className="grow"><b>{job(a.jobId)?.title}</b><div className="muted">{job(a.jobId)?.company} · Applied {a.applied} · Updated {a.updated}</div></div><Status s={a.status} /></div>)}
      </Card>
      <Card title="Upcoming tasks">
        <div className="li"><Icon name="code" /><div className="grow"><b>Frontend Coding Round</b><div className="muted">Due 06 Nov 2026, 11:59 PM IST</div></div><Link className="btn sm" to="/assessments">Start</Link></div>
        <div className="li"><Icon name="cal" /><div className="grow"><b>Interview · Northwind Labs</b><div className="muted">08 Nov 2026, 3:00 PM IST · Video</div></div><Link className="btn sm" to="/interviews">Details</Link></div>
        <div className="li"><Icon name="user" /><div className="grow"><b>Add a project link</b><div className="muted">Improves your match score</div></div><Link className="btn sm" to="/profile">Update</Link></div>
      </Card>
    </div>
    <Card title="Career progress"><div className="grid3">
      <div><b>Profile checklist</b><ul className="check"><li>Contact details added</li><li>Education added</li><li className="todo">Projects: add 2 more</li></ul></div>
      <div><b>Resume readiness</b><Progress value={80} label="Resume readiness" /><p className="muted">Add a GitHub link to finish.</p></div>
      <div><b>Skill-gap suggestion</b><p className="muted">Roles you viewed often ask for TypeScript.</p><Link className="link" to="/guidance">View career guidance</Link></div></div></Card>
  </>)
}
