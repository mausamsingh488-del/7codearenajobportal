import { useState, useEffect } from 'react'
import { Card, PageHead, Btn, Status, Tabs, Progress, Field, Empty } from '../components/ui.jsx'
import { api } from '../api.js'

export function Documents() {
  const [res, setRes] = useState([['Aarav_Mehta_Resume.pdf', '240 KB', '12 Oct 2026'], ['Frontend_Focused.pdf', '198 KB', '20 Oct 2026']])
  const [def, setDef] = useState(0)

  useEffect(() => {
    api.getResumes().then(list => {
      if (Array.isArray(list) && list.length) {
        setRes(list.map(r => [r.name, r.size, r.uploaded]))
        const defIdx = list.findIndex(r => r.isDefault)
        if (defIdx >= 0) setDef(defIdx)
      }
    }).catch(() => {})
  }, [])

  const handleUpload = (e) => {
    const f = e.target.files[0]
    if (f) {
      const sizeStr = Math.ceil(f.size / 1024) + ' KB'
      setRes(prev => [...prev, [f.name, sizeStr, 'Today']])
      api.uploadResume(f.name, sizeStr).catch(() => {})
    }
  }

  return (<>
    <PageHead title="Resume and documents" sub="Documents stay private until you apply or give consent" />
    <Card title="Resumes" action={<label className="btn primary">Upload resume<input type="file" accept=".pdf,.doc,.docx" className="sr" onChange={handleUpload} /></label>}>
      <p className="muted">PDF, DOC or DOCX up to 5 MB.</p>
      {res.map((r, i) => <div className="li" key={r[0]}><div className="grow"><b>{r[0]}</b><div className="muted">{r[1]} · Uploaded {r[2]}</div></div>{i === def ? <span className="badge ok"><b aria-hidden="true">✓</b>Default</span> : <Btn v="sm" onClick={() => setDef(i)}>Make default</Btn>}<Btn v="sm">Preview</Btn><Btn v="sm" onClick={() => { setRes(res.filter((_, k) => k !== i)); setDef(0) }}>Delete</Btn></div>)}
    </Card>
    <div className="grid2">
      <Card title="Other documents">{[['Marksheet · Semester 6', 'Verified'], ['Internship letter', 'Verification Pending']].map(([n, s]) => <div className="li" key={n}><div className="grow"><b>{n}</b></div><Status s={s} /></div>)}<Btn v="sm">Add document</Btn></Card>
      <Card title="Resume checklist"><ul className="check"><li>Contact details</li><li>Education</li><li>Skills</li><li className="todo">GitHub or project links</li></ul><p className="muted">These tips improve readability. They do not guarantee ATS results.</p></Card>
    </div>
  </>)
}
export function Learning() {
  const [enr, setEnr] = useState([1])
  const C = [[1, 'React in Practice', 'Intermediate · 6 weeks', 'Free', 45], [2, 'SQL for Analysts', 'Beginner · 3 weeks', 'Free', 0], [3, 'TypeScript Essentials', 'Intermediate · 2 weeks', '₹499', 0]]
  return (<>
    <PageHead title="Courses and learning" sub="Learning paths based on your career goals" />
    <Card title="Continue learning"><div className="grid3">{C.map(([id, t, m, p, pr]) => <article className="job" key={id}><h3>{t}</h3><p className="muted">{m} · {p} · Certificate available</p>{enr.includes(id) && <Progress value={pr} label={t + ' progress'} />}
      <Btn v="sm primary" onClick={() => !enr.includes(id) && setEnr([...enr, id])}>{enr.includes(id) ? (pr ? 'Resume' : 'Start') : 'Enroll'}</Btn></article>)}</div></Card>
    <Card title="Practice resources"><div className="row wrap"><Btn>Topic tutorials</Btn><Btn>Coding practice</Btn><Btn>Interview questions</Btn><Btn>Mock tests</Btn></div></Card>
  </>)
}
export function Certificates() {
  const [tab, setTab] = useState('Earned'), [c, setC] = useState('')
  const D = { Earned: [['React Fundamentals', '7CodeArena', 'Issued', 'CERT-7A21'], ['SQL Basics', '7CodeArena', 'Verification Pending', 'CERT-7B08']], 'In Progress': [['TypeScript Essentials', '7CodeArena', 'In Progress', '—']] }
  return (<>
    <PageHead title="Certificates" sub="Download and share your achievements" />
    <Card><Tabs items={['Earned', 'In Progress']} value={tab} onChange={setTab} />
      {D[tab].map(([t, i, s, id]) => <div className="li" key={t}><div className="grow"><b>{t}</b><div className="muted">Issuer {i} · Credential ID {id}</div></div><Status s={s} />{s === 'Issued' && <><Btn v="sm">Download PDF</Btn><Btn v="sm" onClick={() => setC(id)}>{c === id ? 'Link copied' : 'Copy verify link'}</Btn></>}</div>)}</Card>
  </>)
}
