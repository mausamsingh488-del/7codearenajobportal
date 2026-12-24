import { useEffect, useState, useMemo } from 'react'
import { Card, PageHead, Tabs, Status, Btn, Empty, Table } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export function Interviews() {
  const [tab, setTab] = useState('Upcoming')
  const [interviews, setInterviews] = useState([])
  const [loading, setLoading] = useState(Boolean(api.getAuthToken?.()))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [modeFilter, setModeFilter] = useState('All')
  const [page, setPage] = useState(1)
  const [rescheduleTarget, setRescheduleTarget] = useState(null)
  const [rescheduleNote, setRescheduleNote] = useState('')
  const PAGE_SIZE = 6

  const loadInterviews = () => {
    if (!api.getAuthToken?.()) {
      setInterviews([])
      setLoading(false)
      return
    }
    setLoading(true)
    api.getInterviews({ page: 1, limit: 100 })
      .then((data) => {
        const list = Array.isArray(data) ? data : (data?.interviews || [])
        setInterviews(list)
        setError('')
      })
      .catch((err) => {
        setError(err.message || 'Could not load interview schedule.')
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadInterviews()
  }, [])

  const updateStatus = async (item, newSt, candidateNote = '') => {
    setError('')
    const prevList = interviews
    setInterviews((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: newSt, ...(candidateNote ? { candidateNote } : {}) } : x)))
    try {
      await api.respondToInterview(item.id, { status: newSt, ...(candidateNote ? { candidateNote } : {}) })
      setNotice(`Interview #${item.id} updated to "${newSt}".`)
      setRescheduleTarget(null)
      setRescheduleNote('')
      setTimeout(() => setNotice(''), 3500)
    } catch (err) {
      setInterviews(prevList)
      setError(err.message || 'Could not update your interview response.')
    }
  }

  const filtered = useMemo(() => {
    return interviews.filter((item) => {
      const s = String(item.status || 'Scheduled').toLowerCase()
      const matchesTab = tab === 'Completed'
        ? s === 'completed'
        : tab === 'Cancelled'
          ? s === 'cancelled'
          : s !== 'completed' && s !== 'cancelled'
      if (!matchesTab) return false
      if (modeFilter !== 'All' && String(item.mode || 'Video').toLowerCase() !== modeFilter.toLowerCase()) return false
      const q = searchQ.trim().toLowerCase()
      if (q && !`${item.role || item.jobTitle || ''} ${item.company || item.employer || ''} ${item.round || ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [interviews, tab, modeFilter, searchQ])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  return (
    <>
      <PageHead title="Interviews" sub="Live schedules, meeting details and attendance confirmations">
        <div className="row wrap" style={{ gap: 8 }}>
          <input
            type="search"
            value={searchQ}
            onChange={(e) => { setSearchQ(e.target.value); setPage(1) }}
            placeholder="Search role or company..."
            aria-label="Search interviews"
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
          />
          <select
            value={modeFilter}
            onChange={(e) => { setModeFilter(e.target.value); setPage(1) }}
            aria-label="Filter interviews by mode"
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
          >
            <option value="All">All Modes</option>
            <option value="Video">Video</option>
            <option value="In-person">In-person</option>
            <option value="Phone">Phone</option>
          </select>
        </div>
      </PageHead>
      {error && <div className="rc-badge bad" role="alert" style={{ marginBottom: 10 }}>{error}</div>}
      {notice && <p className="toast" role="status">{notice}</p>}
      <Card>
        <Tabs items={['Upcoming', 'Completed', 'Cancelled']} value={tab} onChange={(next) => { setTab(next); setPage(1) }} />
        {!api.getAuthToken?.() ? (
          <Empty>Sign in as a candidate to view and confirm interview invitations.</Empty>
        ) : loading ? (
          <p className="muted">Loading interview schedule...</p>
        ) : filtered.length === 0 ? (
          <Empty>No {tab.toLowerCase()} interviews. Scheduled rounds from employers appear here automatically.</Empty>
        ) : (
          <div className="stack" style={{ gap: 18 }}>
            {paged.map((item) => (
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
                {item.candidateNote && <p className="muted" style={{ fontSize: 13 }}><b>Your note:</b> {item.candidateNote}</p>}
                {tab === 'Upcoming' && (
                  <div className="stack" style={{ gap: 8 }}>
                    <div className="row wrap">
                      <Btn v="primary" disabled={item.status === 'Confirmed'} onClick={() => updateStatus(item, 'Confirmed')}>
                        {item.status === 'Confirmed' ? 'Confirmed' : 'Confirm attendance'}
                      </Btn>
                      <Btn onClick={() => { setRescheduleTarget(item.id); setRescheduleNote(item.candidateNote || '') }}>
                        Request reschedule
                      </Btn>
                      {item.link && (
                        <a className="rc-btn sm" href={item.link} target="_blank" rel="noreferrer">
                          Join Meeting Link
                        </a>
                      )}
                    </div>
                    {rescheduleTarget === item.id && (
                      <div className="row wrap" style={{ gap: 8, background: '#F6F8FA', padding: 10, borderRadius: 8 }}>
                        <input
                          value={rescheduleNote}
                          onChange={(e) => setRescheduleNote(e.target.value)}
                          placeholder="Preferred date/time or reason (optional)"
                          aria-label="Reschedule reason"
                          style={{ flex: '1 1 180px', minWidth: 'min(200px, 100%)', padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
                        />
                        <Btn v="sm primary" onClick={() => updateStatus(item, 'Reschedule requested', rescheduleNote)}>Submit Request</Btn>
                        <Btn v="sm" onClick={() => setRescheduleTarget(null)}>Cancel</Btn>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            {totalPages > 1 && (
              <div className="row between items-center" style={{ fontSize: 12.5 }}>
                <span className="muted">Page {safePage} of {totalPages}</span>
                <div className="row" style={{ gap: 6 }}>
                  <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                  <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                </div>
              </div>
            )}
          </div>
        )}
      </Card>
    </>
  )
}
