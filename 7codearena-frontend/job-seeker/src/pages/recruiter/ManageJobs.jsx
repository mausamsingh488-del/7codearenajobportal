import { useState, useEffect } from 'react'
import { Card, Tabs, Table, Badge, Btn, PageHead } from '../../components/ui.jsx'
import { JOBS, tone } from '../../recruiterData.js'
import { api } from '../../api.js'

const TABS = ['All', 'Active', 'Draft', 'Expired', 'Closed', 'Paused']

export default function ManageJobs() {
  const [tab, setTab] = useState('All')
  const [jobs, setJobs] = useState(JOBS)

  const loadJobs = async () => {
    try {
      const data = await api.getJobs()
      if (Array.isArray(data)) setJobs(data)
    } catch (err) {
      console.warn('ManageJobs load error:', err)
    }
  }

  useEffect(() => {
    loadJobs()
  }, [])

  const toggleStatus = async (j) => {
    const nextStatus = j.status === 'Active' || j.status === 'Open' ? 'Paused' : 'Active'
    try {
      await api.updateJob(j.id, { status: nextStatus })
      setJobs(prev => prev.map(item => item.id === j.id ? { ...item, status: nextStatus } : item))
    } catch (err) {
      console.error('Update job status error:', err)
    }
  }

  const extendJob = async (j) => {
    const nextDeadline = '31 Dec 2026'
    try {
      await api.updateJob(j.id, { deadline: nextDeadline, status: 'Active' })
      setJobs(prev => prev.map(item => item.id === j.id ? { ...item, deadline: nextDeadline, status: 'Active' } : item))
    } catch (err) {
      console.error('Extend job error:', err)
    }
  }

  const rows = jobs.filter((j) => tab === 'All' || j.status === tab).map((j) => [
    <b key={j.id}>{j.title}</b>,
    j.dept,
    j.type,
    j.apps || 0,
    j.deadline,
    <Badge key={'b-' + j.id} tone={tone[j.status] || 'ok'}>{j.status}</Badge>,
    <div key={'a-' + j.id} className="row">
      <Btn v="sm" onClick={() => toggleStatus(j)}>
        {j.status === 'Paused' ? 'Activate' : 'Pause'}
      </Btn>
      <Btn v="sm" onClick={() => extendJob(j)}>Extend</Btn>
    </div>
  ])

  return (
    <>
      <PageHead title="Manage jobs" sub="Every requisition, from draft to closed" />
      <Card>
        <Tabs items={TABS} value={tab} onChange={setTab} />
        {rows.length ? (
          <Table cols={['Job', 'Department', 'Type', 'Applicants', 'Deadline', 'Status', 'Actions']} rows={rows} />
        ) : (
          <p className="empty">No {tab.toLowerCase()} jobs yet. Post a job to get started.</p>
        )}
      </Card>
    </>
  )
}
