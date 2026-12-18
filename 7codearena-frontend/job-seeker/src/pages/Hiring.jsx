import { useEffect, useState } from 'react'
import { Card, PageHead, Tabs, Status, Btn, Empty, Table } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export function Interviews() {
  const [tab, setTab] = useState('Upcoming')
  const [interviews, setInterviews] = useState([])
  const [st, setSt] = useState('Scheduled')

  useEffect(() => {
    api.getInterviews().then((data) => {
      if (Array.isArray(data) && data.length) {
        setInterviews(data)
        setSt(data[0].status || 'Scheduled')
      }
    }).catch(() => {})
  }, [])

  const updateStatus = (newSt) => {
    setSt(newSt)
    if (interviews[0]?.id) {
      api.updateInterview(interviews[0].id, { status: newSt }).catch(() => {})
    }
  }

  return (
    <>
      <PageHead title="Interviews" sub="Schedules, meeting details and updates" />
      <Card>
        <Tabs items={['Upcoming', 'Completed', 'Cancelled']} value={tab} onChange={setTab} />
        {tab === 'Upcoming' ? (
          <div className="stack">
            <div className="row between wrap">
              <div>
                <h3>Frontend Engineer · Round 2 (Technical)</h3>
                <p className="muted">Northwind Labs</p>
              </div>
              <Status s={st} />
            </div>
            <Table
              cols={['Date', 'Time', 'Mode', 'Duration']}
              rows={[['08 Nov 2026', '3:00 PM IST', 'Video call', '45 min']]}
            />
            <p><b>Prepare:</b> Be ready to share your screen. Keep your resume and ID handy.</p>
            <div className="row wrap">
              <Btn v="primary" onClick={() => updateStatus('Confirmed')}>Confirm attendance</Btn>
              <Btn onClick={() => updateStatus('Rescheduled')}>Request reschedule</Btn>
              <Btn>Add to calendar</Btn>
              <Btn>Join link (available 10 min before)</Btn>
            </div>
          </div>
        ) : (
          <Empty>No {tab.toLowerCase()} interviews. Results appear here when the employer releases them.</Empty>
        )}
      </Card>
    </>
  )
}
