import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Btn, Status, Modal, Field, Empty } from '../components/ui.jsx'
function JobModal({ job, onClose }) {
  const { apps, apply } = useOutletContext()
  const [step, setStep] = useState(0), [id, setId] = useState(''), [ans, setAns] = useState('')
  const done = apps.some((a) => a.jobId === job.id)
  return (
    <Modal title={job.title + ' · ' + job.company} onClose={onClose}>
      {step === 0 && <div className="stack">
        <p>{job.company}{job.verified && <span className="badge ok" style={{ marginLeft: 8 }}><b aria-hidden="true">✓</b>Verified company</span>}</p>
        <p className="muted">{job.loc} · {job.mode} · {job.type} · {job.exp} · {job.pay}</p>
        <div><b>Skills</b><div className="row wrap">{job.skills.map((s) => <span className="chip" key={s}>{s}</span>)}</div></div>
        <p><b>Eligibility:</b> {job.elig}</p><p><b>Deadline:</b> {job.deadline} (IST) · <Status s={job.status} /></p>
        <p className="muted">Selection stages: resume review, coding assessment, interview. Recruiters contact you only through 7CodeArena messages.</p>
        <div className="row end"><Btn>Report job</Btn><Btn v="primary" disabled={done || job.status === 'Closed'} onClick={() => setStep(1)}>{done ? 'Already applied' : job.status === 'Closed' ? 'Closed' : 'Apply now'}</Btn></div></div>}
      {step === 1 && <div className="stack"><h3>1. Confirm profile and resume</h3><Field label="Resume version"><select><option>Aarav_Mehta_Resume.pdf (default)</option><option>Frontend_Focused.pdf</option></select></Field>
        <Field label="Why are you a good fit?" wide><textarea rows="3" value={ans} onChange={(e) => setAns(e.target.value)} /></Field><div className="row end"><Btn onClick={() => setStep(0)}>Back</Btn><Btn v="primary" onClick={() => setStep(2)}>Review</Btn></div></div>}
      {step === 2 && <div className="stack"><h3>2. Review your application</h3><p>Resume: Aarav_Mehta_Resume.pdf</p><p>Answer: {ans || 'No answer added'}</p><div className="row end"><Btn onClick={() => setStep(1)}>Edit</Btn><Btn v="primary" onClick={() => { setId(apply(job)); setStep(3) }}>Submit application</Btn></div></div>}
      {step === 3 && <div className="stack"><p className="toast" role="status">Application submitted. Your application ID is {id}.</p><p className="muted">Next steps: the employer reviews your profile. Track progress in My Applications.</p><div className="row end"><Btn v="primary" onClick={onClose}>Done</Btn></div></div>}
    </Modal>
  )
}
function Card2({ j, open }) {
  const { saved, toggleSave, apps } = useOutletContext()
  return (
    <article className="card job"><div className="row between"><h3>{j.title}</h3><Status s={j.status} /></div>
      <p className="muted">{j.company}{j.verified ? ' · Verified' : ''} · {j.loc} · {j.mode} · {j.type} · {j.exp}</p>
      <p><b>{j.pay}</b> · Deadline {j.deadline}</p><div className="row wrap">{j.skills.map((s) => <span className="chip" key={s}>{s}</span>)}</div>
      <div className="row wrap"><Btn v="sm" onClick={() => open(j)}>View details</Btn><Btn v="sm" onClick={() => toggleSave(j.id)} aria-pressed={saved.includes(j.id)}>{saved.includes(j.id) ? 'Saved' : 'Save'}</Btn>
        <Btn v="sm primary" disabled={j.status === 'Closed' || apps.some((a) => a.jobId === j.id)} onClick={() => open(j)}>{apps.some((a) => a.jobId === j.id) ? 'Applied' : 'Apply'}</Btn></div></article>
  )
}
export function FindJobs() {
  const { jobs } = useOutletContext()
  const [q, setQ] = useState(''), [mode, setMode] = useState(''), [type, setType] = useState(''), [sort, setSort] = useState('match'), [sel, setSel] = useState(null)
  const list = jobs.filter((j) => (!q || (j.title + j.company + j.skills.join()).toLowerCase().includes(q.toLowerCase())) && (!mode || j.mode === mode) && (!type || j.type === type))
    .sort((a, b) => (sort === 'match' ? b.match - a.match : a.deadline.localeCompare(b.deadline)))
  return (<>
    <PageHead title="Find jobs" sub="Search openings that fit your skills and eligibility" />
    <Card><div className="filters">
      <Field label="Search"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title, company or skill" /></Field>
      <Field label="Work mode"><select value={mode} onChange={(e) => setMode(e.target.value)}><option value="">All</option><option>Remote</option><option>Hybrid</option><option>On-site</option></select></Field>
      <Field label="Job type"><select value={type} onChange={(e) => setType(e.target.value)}><option value="">All</option><option>Full-time</option><option>Intern</option></select></Field>
      <Field label="Sort by"><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="match">Best match</option><option value="deadline">Deadline</option></select></Field>
      <Btn onClick={() => { setQ(''); setMode(''); setType('') }}>Clear filters</Btn></div></Card>
    <p className="muted" role="status">{list.length} jobs found</p>
    {list.length ? <div className="grid2">{list.map((j) => <Card2 key={j.id} j={j} open={setSel} />)}</div> : <Empty>No jobs match these filters. Clear filters to see all openings.</Empty>}
    {sel && <JobModal job={sel} onClose={() => setSel(null)} />}
  </>)
}
export function SavedJobs() {
  const { jobs, saved, toggleSave } = useOutletContext()
  const [sel, setSel] = useState(null)
  const list = jobs.filter((j) => saved.includes(j.id))
  return (<>
    <PageHead title="Saved jobs" sub="Jobs you bookmarked to apply later" />
    {list.length ? <div className="grid2">{list.map((j) => <Card key={j.id}><div className="row between"><h3>{j.title}</h3><Status s={j.status} /></div><p className="muted">{j.company} · {j.loc} · {j.pay}</p><p>Deadline {j.deadline}</p>
      <div className="row wrap"><Btn v="sm primary" onClick={() => setSel(j)}>Apply now</Btn><Btn v="sm" onClick={() => setSel(j)}>View details</Btn><Btn v="sm" onClick={() => toggleSave(j.id)}>Remove</Btn></div></Card>)}</div> : <Empty>You have no saved jobs. Save a job from Find Jobs to see it here.</Empty>}
    {sel && <JobModal job={sel} onClose={() => setSel(null)} />}
  </>)
}
