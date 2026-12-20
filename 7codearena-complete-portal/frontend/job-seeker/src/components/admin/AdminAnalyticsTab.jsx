import { useState, useEffect } from 'react'
import { Card, Stat, Table, Badge } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { statusTone } from './AdminControls.jsx'

export default function AdminAnalyticsTab() {
  const [analytics, setAnalytics] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    setLoading(true)
    api
      .getAdminAnalytics()
      .then((res) => setAnalytics(res.data || res))
      .catch((err) => setError(err.message || 'Failed to load analytics'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <p className="muted" style={{ padding: 16 }}>Calculating platform analytics...</p>
  if (error) return <p className="toast" role="alert">{error}</p>
  if (!analytics) return <p className="empty">No analytics data available.</p>

  const {
    jobStats = {},
    applicationStats = {},
    recruiterActivity = [],
    userGrowth = [],
    categoryAnalytics = []
  } = analytics

  const appEntries = Object.entries(applicationStats.byStatus || {})
  const maxAppCount = Math.max(1, ...appEntries.map(([, count]) => count))
  const maxCatJobs = Math.max(1, ...categoryAnalytics.map((c) => c.jobsCount || 0))

  return (
    <div className="stack" style={{ marginTop: 12, gap: 16 }}>
      <div className="grid4">
        <Stat label="Active Postings" value={jobStats.active ?? 0} note={`${jobStats.total ?? 0} total jobs`} tone="ok" />
        <Stat label="Total Views" value={jobStats.totalViews ?? 0} note={`${jobStats.pending ?? 0} pending · ${jobStats.expired ?? 0} expired`} />
        <Stat label="Total Applications" value={applicationStats.total ?? 0} note={`${applicationStats.reported ?? 0} flagged`} tone="info" />
        <Stat label="Open Fraud Reports" value={analytics.openFraudReports ?? 0} note={`${analytics.fraudReportsCount ?? 0} total reports`} tone={analytics.openFraudReports ? 'bad' : 'ok'} />
      </div>

      <div className="grid2">
        <Card title="Application Pipeline Breakdown">
          {appEntries.length === 0 ? (
            <p className="empty">No applications recorded yet.</p>
          ) : (
            <div className="bars">
              {appEntries.map(([stage, count]) => (
                <div key={stage}>
                  <i style={{ height: `${Math.max(8, Math.round((count / maxAppCount) * 100))}%`, background: '#3A0F34' }} />
                  <span>{stage} ({count})</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Job Category Analytics">
          {categoryAnalytics.length === 0 ? (
            <p className="empty">No job category data available.</p>
          ) : (
            <div className="bars">
              {categoryAnalytics.slice(0, 6).map((cat) => (
                <div key={cat.category}>
                  <i style={{ height: `${Math.max(10, Math.round((cat.jobsCount / maxCatJobs) * 100))}%`, background: '#0B557A' }} />
                  <span>{cat.category} ({cat.jobsCount})</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid2">
        <Card title="Top Recruiter Activity">
          {recruiterActivity.length === 0 ? (
            <p className="empty">No recruiter activity recorded yet.</p>
          ) : (
            <Table
              cols={['Recruiter / Company', 'Jobs Posted', 'Active', 'Applicants', 'Status']}
              rows={recruiterActivity.map((rec) => [
                <div key={`ra-${rec.uid}`}>
                  <b>{rec.name}</b>
                  <div className="muted" style={{ fontSize: 11 }}>{rec.email}</div>
                </div>,
                rec.jobsPosted,
                rec.activeJobs,
                rec.totalApplicants,
                <Badge key={`rs-${rec.uid}`} tone={statusTone(rec.status)}>{rec.status}</Badge>
              ])}
            />
          )}
        </Card>

        <Card title="User Registration Growth">
          {userGrowth.length === 0 ? (
            <p className="empty">No registration timeline records found.</p>
          ) : (
            <Table
              cols={['Period', 'Job Seekers', 'Recruiters / Admins', 'Total Signups']}
              rows={userGrowth.map((row) => [row.period, row.seekers, row.recruiters, <b>{row.total}</b>])}
            />
          )}
        </Card>
      </div>
    </div>
  )
}
