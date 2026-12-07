import { Link } from 'react-router-dom'
import { RIcon } from './RecruiterIcons.jsx'

export default function JobPerformanceCard({ jobPerformance, jobs = [], basePath = '/recruiter' }) {
  const statusBreakdown = jobPerformance?.statusBreakdown || {
    active: jobs.filter(j => j.status === 'Active' || j.status === 'Open').length,
    paused: jobs.filter(j => j.status === 'Paused').length,
    draft: jobs.filter(j => j.status === 'Draft').length,
    expired: jobs.filter(j => j.status === 'Expired').length,
    closed: jobs.filter(j => j.status === 'Closed').length
  }

  const topJobs = jobPerformance?.topJobs || [...jobs]
    .sort((a, b) => (Number(b.apps) || 0) - (Number(a.apps) || 0))
    .slice(0, 6)
    .map(j => ({
      id: j.id,
      title: j.title,
      dept: j.dept || j.category,
      type: j.type,
      status: j.status,
      apps: Number(j.apps) || 0,
      views: Number(j.views) || 0,
      conversionRate: j.views > 0 ? Number(((Number(j.apps) || 0) / j.views * 100).toFixed(1)) : null,
      deadline: j.deadline
    }))

  const maxApps = Math.max(1, ...topJobs.map(j => j.apps || 0))

  return (
    <section className="rc-card" aria-label="Job Performance">
      <div className="rc-card-head">
        <div className="rc-card-title-wrap">
          <RIcon name="chart" size={18} />
          <div>
            <h2 className="rc-card-title">Job Performance</h2>
            <div className="rc-card-sub">Most popular requisitions, applications, views & conversion</div>
          </div>
        </div>
        <Link to={`${basePath}/jobs`} className="rc-btn sm">Manage All Jobs</Link>
      </div>

      {/* Status Distribution Chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <span className="rc-badge ok">Active: {statusBreakdown.active}</span>
        <span className="rc-badge warn">Paused: {statusBreakdown.paused}</span>
        <span className="rc-badge">Draft: {statusBreakdown.draft}</span>
        <span className="rc-badge bad">Expired: {statusBreakdown.expired}</span>
        <span className="rc-badge">Closed: {statusBreakdown.closed}</span>
      </div>

      {topJobs.length === 0 ? (
        <div style={{ padding: 24, textAlign: 'center', color: '#667085', fontSize: 13 }}>
          No jobs posted yet. Create your first job to track applicant volume.
        </div>
      ) : (
        <div className="tw">
          <table>
            <thead>
              <tr>
                <th>Role</th>
                <th>Status</th>
                <th>Applications</th>
                <th>Views</th>
                <th>Conv.</th>
              </tr>
            </thead>
            <tbody>
              {topJobs.map((j) => (
                <tr key={j.id || j.title}>
                  <td>
                    <div style={{ fontWeight: 650, color: '#101828' }}>{j.title}</div>
                    <div style={{ fontSize: 11.5, color: '#667085' }}>{j.dept} · {j.type}</div>
                  </td>
                  <td>
                    <span className={`rc-badge ${j.status === 'Active' ? 'ok' : j.status === 'Expired' ? 'bad' : 'warn'}`}>
                      {j.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ minWidth: 28 }}>{j.apps}</strong>
                      <div style={{ width: 64, height: 6, borderRadius: 99, background: '#E8EDF2', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.round((j.apps / maxApps) * 100)}%`,
                            height: '100%',
                            background: '#3A0F34'
                          }}
                        />
                      </div>
                    </div>
                  </td>
                  <td>{j.views > 0 ? j.views : '—'}</td>
                  <td>{j.conversionRate != null ? `${j.conversionRate}%` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
