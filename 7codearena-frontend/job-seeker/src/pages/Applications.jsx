import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Tabs, Status, Btn, Empty, Modal } from '../components/ui.jsx'
import { PIPELINE } from '../data.js'
const TABS = ['All', 'Applied', 'Under Review', 'Shortlisted', 'Rejected', 'Withdrawn']
export default function Applications() {
  const { jobs, apps, setApps } = useOutletContext()
  const [tab, setTab] = useState('All'), [q, setQ] = useState(''), [sel, setSel] = useState(null), [ask, setAsk] = useState(false)
  const job = (a) => jobs.find((j) => j.id === a.jobId)
  const list = apps.filter((a) => (tab === 'All' || a.status === tab) && (job(a).title + job(a).company).toLowerCase().includes(q.toLowerCase()))
  const a = apps.find((x) => x.id === sel)
  const idx = a ? PIPELINE.indexOf(a.status) : -1
  return (<>
    <PageHead title="My applications" sub="Track every application from submission to offer" />
    <Card><Tabs items={TABS} value={tab} onChange={setTab} /><input className="inline" type="search" placeholder="Search by company or role" aria-label="Search applications" value={q} onChange={(e) => setQ(e.target.value)} />
      {list.length ? list.map((x) => <div className="li" key={x.id}><div className="grow"><b>{job(x).title}</b><div className="muted">{job(x).company} · {job(x).loc} · {x.id} · Applied {x.applied}</div><div className="muted">Next: {x.next}</div></div><Status s={x.status} /><Btn v="sm" onClick={() => setSel(x.id)}>View details</Btn></div>) : <Empty>No applications here yet. Find a job to apply.</Empty>}
    </Card>
    {a && <Modal title={job(a).title + ' · ' + a.id} onClose={() => { setSel(null); setAsk(false) }}>
      <div className="stack"><Status s={a.status} />
        <ol className="timeline">{PIPELINE.slice(0, 6).map((s, i) => <li key={s} className={a.status === 'Withdrawn' || a.status === 'Rejected' ? '' : i <= idx ? 'done' : ''}><b aria-hidden="true">{i <= idx && a.status !== 'Rejected' && a.status !== 'Withdrawn' ? '✓' : '○'}</b> {s}</li>)}</ol>
        <p className="muted">Resume submitted: Aarav_Mehta_Resume.pdf. Status updates depend on the employer.</p>
        {ask ? <div className="row end"><span>Withdraw this application?</span><Btn onClick={() => setAsk(false)}>Keep it</Btn><Btn v="danger" onClick={() => { setApps(apps.map((x) => (x.id === a.id ? { ...x, status: 'Withdrawn', next: 'Withdrawn by you' } : x))); setAsk(false) }}>Yes, withdraw</Btn></div>
          : <div className="row end">{!['Withdrawn', 'Rejected', 'Hired'].includes(a.status) && <Btn v="danger" onClick={() => setAsk(true)}>Withdraw</Btn>}</div>}</div></Modal>}
  </>)
}
