import { Card, Stat, Badge, Btn } from '../UI.jsx'
import { statusTone } from './AdminControls.jsx'

export default function AdminOverviewTab({ dashboard, onNavigateTab, loading }) {
  if (loading && !dashboard) {
    return <p className="muted" style={{ padding: '20px 0' }}>Loading dashboard overview...</p>
  }

  const data = dashboard || {}
  const activities = data.recentActivities || []

  return (
    <div className="stack" style={{ marginTop: 12, gap: 16 }}>
      <div className="grid4">
        <Stat label="Total Jobs" value={data.totalJobs ?? 0} note={`${data.expiredJobs ?? 0} expired · ${data.pausedJobs ?? 0} paused`} />
        <Stat label="Active Jobs" value={data.activeJobs ?? 0} note={`${data.expiringSoonJobs ?? 0} expiring soon`} tone="ok" />
        <Stat
          label="Pending Job Approvals"
          value={data.pendingJobApprovals ?? 0}
          note={`${data.totalRenewals ?? 0} total renewals`}
          tone={data.pendingJobApprovals ? 'warn' : 'ok'}
        />
        <Stat
          label="Expired / Rejected Jobs"
          value={(data.expiredJobs ?? 0) + (data.rejectedJobs ?? 0)}
          note={`${data.expiredJobs ?? 0} expired · ${data.closedJobs ?? 0} closed`}
          tone={data.expiredJobs || data.rejectedJobs ? 'bad' : 'info'}
        />
      </div>

      <div className="grid4">
        <Stat
          label="Total Recruiters"
          value={data.totalRecruiters ?? 0}
          note={`${data.pendingCompanies ?? 0} pending verification`}
          tone={data.pendingCompanies ? 'warn' : 'ok'}
        />
        <Stat label="Total Job Seekers" value={data.totalJobSeekers ?? data.totalUsers ?? 0} note="Registered candidates" />
        <Stat
          label="Total Applications"
          value={data.totalApplications ?? 0}
          note={`${data.reportedApplicationsCount ?? 0} flagged`}
          tone={data.reportedApplicationsCount ? 'warn' : 'info'}
        />
        <Stat
          label="Open Fraud Reports"
          value={data.reportedJobsCount ?? 0}
          note="Community trust queue"
          tone={data.reportedJobsCount ? 'bad' : 'ok'}
        />
      </div>

      <div className="grid2">
        <Card
          title="Recent Activities"
          action={<Btn v="sm" onClick={() => onNavigateTab('Activity & Governance')}>View Full Audit Logs</Btn>}
        >
          {activities.length === 0 ? (
            <p className="empty">No recent platform activity recorded yet.</p>
          ) : (
            <div className="stack" style={{ gap: 8 }}>
              {activities.map((item) => (
                <div key={item.id} className="li" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <Badge tone={item.type === 'admin_action' ? 'info' : 'ok'}>
                        {item.type === 'admin_action' ? 'Admin' : 'Activity'}
                      </Badge>
                      <strong style={{ fontSize: 13 }}>{item.title}</strong>
                    </div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                      {item.actor ? `${item.actor} · ` : ''}{item.detail || 'Recorded event'}
                    </div>
                  </div>
                  <span className="muted" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>
                    {item.time ? (String(item.time).includes('T') ? new Date(item.time).toLocaleString('en-IN') : item.time) : 'Recent'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Quick Moderation Queues">
          <div className="stack" style={{ gap: 10 }}>
            <div className="li" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b>Recruiter & Company Verifications</b>
                <div className="muted" style={{ fontSize: 12 }}>{data.pendingCompanies ?? 0} account(s) waiting for review</div>
              </div>
              <Btn v="sm primary" onClick={() => onNavigateTab('Recruiters')}>Review</Btn>
            </div>
            <div className="li" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b>Job Postings & Expired Queue</b>
                <div className="muted" style={{ fontSize: 12 }}>
                  {data.pendingJobApprovals ?? 0} pending · {data.expiredJobs ?? 0} expired
                </div>
              </div>
              <Btn v="sm" onClick={() => onNavigateTab('Jobs')}>Manage Jobs</Btn>
            </div>
            <div className="li" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b>Suspicious Applications & Fraud Reports</b>
                <div className="muted" style={{ fontSize: 12 }}>
                  {data.reportedApplicationsCount ?? 0} flagged applications · {data.reportedJobsCount ?? 0} reports
                </div>
              </div>
              <Btn v="sm" onClick={() => onNavigateTab('Applications')}>Inspect</Btn>
            </div>
            <div className="li" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <b>Platform Reports & Growth Analytics</b>
                <div className="muted" style={{ fontSize: 12 }}>View category trends, conversion & recruiter activity</div>
              </div>
              <Btn v="sm" onClick={() => onNavigateTab('Analytics')}>Open Analytics</Btn>
            </div>
          </div>
        </Card>
      </div>
    </div>
  )
}
