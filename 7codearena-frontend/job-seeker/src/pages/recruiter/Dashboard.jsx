import { useState, useEffect } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { Card, Stat, Badge, Avatar, PageHead, Btn } from '../../components/ui.jsx'
import { INTERVIEWS, tone } from '../../recruiterData.js'
import { api } from '../../api.js'

const FUNNEL = [['Applied', 100], ['Screened', 72], ['Assessed', 50], ['Interviewed', 30], ['Hired', 12]]

export default function Dashboard() {
  const { candidates, stats } = useOutletContext()
  const [interviews, setInterviews] = useState(INTERVIEWS)
  const [jobsCount, setJobsCount] = useState(12)

  useEffect(() => {
    api.getInterviews().then(data => {
      if (Array.isArray(data)) setInterviews(data)
    }).catch(() => {})
    api.getJobs().then(jobs => {
      if (Array.isArray(jobs)) setJobsCount(jobs.filter(j => j.status === 'Active' || j.status === 'Open').length)
    }).catch(() => {})
  }, [])

  const shortlistedCount = candidates.filter(c => c.status === 'Shortlisted').length

  return (
    <>
      <PageHead title="Dashboard" sub="Where your hiring stands today">
        <Link to="/post-job"><Btn v="primary">Post a job</Btn></Link>
      </PageHead>
      <div className="grid4">
        <Stat label="Active jobs" value={stats?.activeJobs || jobsCount} note="Live on portal" tone="warn" />
        <Stat label="Total applicants" value={candidates.length} note="Real-time synchronized" />
        <Stat label="Shortlisted" value={shortlistedCount} note="Ready for round 2" tone="ok" />
        <Stat label="Interviews" value={interviews.length} note="Scheduled rounds" />
      </div>
      <div className="grid2">
        <Card title="Hiring funnel">
          {FUNNEL.map(([n, w], i) => (
            <div className="funnel" key={n}>
              <span>{n}</span>
              <i style={{ width: w + '%', opacity: 1 - i * 0.14 }} />
              <b>{w}%</b>
            </div>
          ))}
        </Card>
        <Card title="Recent applications" action={<Link to="/applicants" className="link">View all</Link>}>
          {candidates.slice(0, 4).map((c) => (
            <div className="li" key={c.id}>
              <Avatar name={c.name} />
              <div className="grow">
                <b>{c.name}</b>
                <div className="muted">{c.role} · AI match {c.ai}%</div>
              </div>
              <Badge tone={tone[c.status] || 'ok'}>{c.status}</Badge>
            </div>
          ))}
        </Card>
      </div>
      <Card title="Today's interviews" action={<Link to="/interviews" className="link">Open calendar</Link>}>
        {interviews.map((i) => (
          <div className="li" key={i.id || i.time}>
            <b className="time">{i.time}</b>
            <div className="grow">
              <b>{i.name}</b>
              <div className="muted">{i.round}</div>
            </div>
            <Badge tone="info">{i.mode}</Badge>
          </div>
        ))}
      </Card>
    </>
  )
}
