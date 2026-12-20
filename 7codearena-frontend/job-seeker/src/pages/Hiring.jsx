import { useEffect, useState, useMemo } from 'react'
import { Card, PageHead, Tabs, Status, Btn, Empty, Table } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export function Interviews() {
  const [tab, setTab] = useState('Upcoming')
  const [interviews, setInterviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')

  const loadInterviews = () => {
    setLoading(true)
    api.getInterviews()
      .then((data) => {
        if (Array.isArray(data)) setInterviews(data)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadInterviews()
  }, [])

  const updateStatus = async (item, newSt) => {
    setInterviews((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: newSt } : x)))
    try {
      await api.respondToInterview(item.id, { status: newSt })
      setNotice(`Interview #${item.id} updated to "${newSt}".`)
      setTimeout(() => setNotice(''), 3500)
    } catch (err) {
      setNotice(err.message || 'Sign in as a candidate to update your interview response.')
      setTimeout(() => setNotice(''), 3500)
    }
  }

  const filtered = useMemo(() => {
    return interviews.filter((item) => {
      const s = String(item.status || 'Scheduled').toLowerCase()
      if (tab === 'Completed') return s === 'completed'
      if (tab === 'Cancelled') return s === 'cancelled'
      return s !== 'completed' && s !== 'cancelled'
    })
  }, [interviews, tab])

  return (
    <>
      <PageHead title="Interviews" sub="Live schedules, meeting details and attendance confirmations" />
      {notice && <p className="toast" role="status">{notice}</p>}
      <Card>
        <Tabs items={['Upcoming', 'Completed', 'Cancelled']} value={tab} onChange={setTab} />
        {loading ? (
          <p className="muted">Loading interview schedule...</p>
        ) : filtered.length === 0 ? (
          <Empty>No {tab.toLowerCase()} interviews. Scheduled rounds from employers appear here automatically.</Empty>
        ) : (
          <div className="stack" style={{ gap: 18 }}>
            {filtered.map((item) => (
              <div key={item.id} className="stack" style={{ paddingBottom: 14, borderBottom: '1px solid #EAEEF2' }}>
                <div className="row between wrap">
                  <div>
                    <h3 style={{ margin: 0 }}>{item.role || item.jobTitle || 'Interview'} · {item.round || 'Technical Round'}</h3>
                    <p className="muted" style={{ margin: '2px 0 0' }}>{item.company || item.employer || '7CodeArena Partner'}</p>
                  </div>
                  <Status s={item.status || 'Scheduled'} />
                </div>
                <Table
                  cols={['Date', 'Time', 'Mode', 'Duration']}
                  rows={[[item.date || 'TBD', item.time || 'TBD', item.mode || 'Video', item.duration || '45 min']]}
                />
                {item.notes && <p className="muted" style={{ fontSize: 13 }}><b>Notes:</b> {item.notes}</p>}
                {tab === 'Upcoming' && (
                  <div className="row wrap">
                    <Btn v="primary" onClick={() => updateStatus(item, 'Confirmed')}>Confirm attendance</Btn>
                    <Btn onClick={() => updateStatus(item, 'Reschedule requested')}>Request reschedule</Btn>
                    {item.link && (
                      <a className="rc-btn sm" href={item.link} target="_blank" rel="noreferrer">
                        Join Meeting Link
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </>
  )
}
