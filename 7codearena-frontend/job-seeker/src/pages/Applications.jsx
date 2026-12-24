import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Card, PageHead, Tabs, Status, Btn, Empty, Modal } from '../components/UI.jsx'
import { api } from '../utils/api.js'
import { PIPELINE } from '../utils/data.js'

const TABS = ['All', 'Applied', 'Under Review', 'Shortlisted', 'Interview', 'Selected', 'Rejected', 'Withdrawn']
const KANBAN_COLS = [
  { key: 'Applied', label: 'Applied', match: s => s === 'Applied' || s === 'Under Review' },
  { key: 'Shortlisted', label: 'Shortlisted', match: s => s === 'Shortlisted' || s === 'Assessment Pending' || s === 'Assessment Completed' },
  { key: 'Interview', label: 'Interview', match: s => (s || '').toLowerCase().includes('interview') },
  { key: 'Selected', label: 'Selected / Offer', match: s => ['Selected', 'Offer Released', 'Hired'].includes(s) },
  { key: 'Rejected', label: 'Rejected / Closed', match: s => s === 'Rejected' || s === 'Withdrawn' }
]

const TIMELINE_STEPS = ['Applied', 'Resume Viewed', 'Technical Test', 'Interview', 'Offer']

function getStageIndex(status = '') {
  const s = status.toLowerCase()
  if (s.includes('offer') || s.includes('selected') || s.includes('hired')) return 4
  if (s.includes('interview')) return 3
  if (s.includes('assessment') || s.includes('shortlisted')) return 2
  if (s.includes('review')) return 1
  return 0
}

export default function Applications() {
  const { jobs = [], apps = [], initialLoading = false, withdrawApplication, deleteApplication } = useOutletContext() || {}
  const [tab, setTab] = useState('All')
  const [viewMode, setViewMode] = useState('kanban') // 'kanban' | 'list'
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 8
  const [sel, setSel] = useState(null)
  const [ask, setAsk] = useState(false)
  const [withdrawing, setWithdrawing] = useState(false)
  const [actionError, setActionError] = useState('')

  const job = (a) => jobs.find((j) => j.id === a.jobId) || { title: a.role || 'Role', company: a.company || 'Company', loc: 'Remote' }
  const list = apps.filter((a) => {
    const matchesTab = tab === 'All' ||
      (tab === 'Interview' ? (a.status || '').toLowerCase().includes('interview') : a.status === tab)
    const j = job(a)
    return matchesTab && (j.title + j.company).toLowerCase().includes(q.toLowerCase())
  })
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedList = list.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)
  const a = apps.find((x) => x.id === sel)
  const idx = a ? PIPELINE.indexOf(a.status) : -1

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="My applications" sub="Track every application from submission to offer">
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className={`rc-btn sm ${viewMode === 'kanban' ? 'primary' : ''}`}
            onClick={() => setViewMode('kanban')}
          >
            Kanban Board
          </button>
          <button
            type="button"
            className={`rc-btn sm ${viewMode === 'list' ? 'primary' : ''}`}
            onClick={() => setViewMode('list')}
          >
            List View
          </button>
        </div>
      </PageHead>

      <Card>
        <div className="row wrap between" style={{ gap: 12 }}>
          <Tabs items={TABS} value={tab} onChange={(next) => { setTab(next); setPage(1) }} />
          <input
            className="inline"
            type="search"
            placeholder="Search by company or role"
            aria-label="Search applications"
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1) }}
            style={{ flex: '1 1 200px', minWidth: 'min(220px, 100%)' }}
          />
        </div>

        {initialLoading && apps.length === 0 ? (
          <p className="muted" style={{ padding: '16px 4px' }}>Loading your applications...</p>
        ) : viewMode === 'kanban' ? (
          list.length === 0 ? (
            <Empty>No applications match your filter. Find a job to apply.</Empty>
          ) : (
            <div className="sk-kanban" aria-label="Application Kanban Tracker">
              {KANBAN_COLS.map(col => {
                const colItems = list.filter(item => col.match(item.status))
                return (
                  <div key={col.key} className="sk-kanban-col">
                    <div className="sk-kanban-head">
                      <span>{col.label}</span>
                      <span className="rc-badge primary">{colItems.length}</span>
                    </div>
                    {colItems.length === 0 ? (
                      <div style={{ fontSize: 12, color: '#667085', padding: '10px 4px' }}>No applications</div>
                    ) : (
                      colItems.map(x => {
                        const j = job(x)
                        const stepIdx = getStageIndex(x.status)
                        return (
                          <article key={x.id} className="sk-kanban-card">
                            <strong style={{ fontSize: 13 }}>{j.title}</strong>
                            <div style={{ fontSize: 11.5, color: '#667085' }}>{j.company} · {j.loc}</div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                              <Status s={x.status} />
                              <span style={{ fontSize: 11, color: '#667085' }}>{x.applied}</span>
                            </div>
                            <div style={{ display: 'flex', gap: 3, marginTop: 6 }} title={TIMELINE_STEPS[stepIdx]}>
                              {TIMELINE_STEPS.map((st, i) => (
                                <span
                                  key={st}
                                  style={{
                                    flex: 1,
                                    height: 4,
                                    borderRadius: 99,
                                    background: x.status === 'Rejected' || x.status === 'Withdrawn'
                                      ? '#E5E7EB'
                                      : i <= stepIdx ? '#3B1835' : '#E5E7EB'
                                  }}
                                />
                              ))}
                            </div>
                            <button type="button" className="rc-btn sm" onClick={() => setSel(x.id)} style={{ marginTop: 4 }}>
                              Details
                            </button>
                          </article>
                        )
                      })
                    )}
                  </div>
                )
              })}
            </div>
          )
        ) : list.length ? (
          <>
            {pagedList.map((x) => {
              const j = job(x)
              return (
                <div className="li" key={x.id}>
                  <div className="grow">
                    <b>{j.title}</b>
                    <div className="muted">{j.company} · {j.loc} · {x.id} · Applied {x.applied}</div>
                    <div className="muted">Next: {x.next}</div>
                  </div>
                  <Status s={x.status} />
                  <Btn v="sm" onClick={() => { setActionError(''); setSel(x.id) }}>View details</Btn>
                </div>
              )
            })}
            {totalPages > 1 && (
              <div className="row between items-center" style={{ marginTop: 12, fontSize: 12.5 }}>
                <span className="muted">Page {safePage} of {totalPages}</span>
                <div className="row" style={{ gap: 6 }}>
                  <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                  <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
                </div>
              </div>
            )}
          </>
        ) : (
          <Empty>No applications here yet. Find a job to apply.</Empty>
        )}
      </Card>

      {a && (
        <Modal title={job(a).title + ' · ' + a.id} onClose={() => { setSel(null); setAsk(false) }}>
          <div className="stack">
            <Status s={a.status} />
            <ol className="timeline">
              {PIPELINE.slice(0, 6).map((s, i) => (
                <li key={s} className={a.status === 'Withdrawn' || a.status === 'Rejected' ? '' : i <= idx ? 'done' : ''}>
                  <b aria-hidden="true">{i <= idx && a.status !== 'Rejected' && a.status !== 'Withdrawn' ? '✓' : '○'}</b> {s}
                </li>
              ))}
            </ol>
            <p className="muted">
              Resume submitted: {a.resume || 'Master_Resume.pdf'}
              {a.resumeUrl && (
                <>
                  {' · '}
                  <button
                    type="button"
                    className="link"
                    style={{ background: 'none', border: 0, cursor: 'pointer', padding: 0, font: 'inherit' }}
                    onClick={() => api.downloadAuthorizedFile(a.resumeUrl).catch((err) => setActionError(err.message || 'Unable to open file'))}
                  >
                    View uploaded file
                  </button>
                </>
              )}
              . Status updates depend on the employer.
            </p>
            {a.currentPhotoUrl && (
              <div>
                <img
                  src={`${API_ORIGIN}${a.currentPhotoUrl}`}
                  alt="Submitted applicant"
                  style={{ width: 64, height: 64, borderRadius: 8, objectFit: 'cover', border: '1px solid #DDE3E8' }}
                />
              </div>
            )}
            {actionError && <div className="rc-badge bad" role="alert">{actionError}</div>}
            {ask ? (
              <div className="row end">
                <span>Withdraw or delete this application?</span>
                <Btn disabled={withdrawing} onClick={() => setAsk(false)}>Keep it</Btn>
                <Btn
                  disabled={withdrawing}
                  onClick={async () => {
                    setActionError('')
                    setWithdrawing(true)
                    try {
                      if (withdrawApplication) {
                        await withdrawApplication(a.id)
                      }
                      setAsk(false)
                    } catch (err) {
                      setActionError(err.message || 'Could not withdraw application.')
                    } finally {
                      setWithdrawing(false)
                    }
                  }}
                >
                  {withdrawing ? 'Withdrawing...' : 'Mark Withdrawn'}
                </Btn>
                <Btn
                  v="danger"
                  disabled={withdrawing}
                  onClick={async () => {
                    setActionError('')
                    try {
                      if (deleteApplication) await deleteApplication(a.id)
                      setSel(null)
                      setAsk(false)
                    } catch (err) {
                      setActionError(err.message || 'Could not delete application.')
                    }
                  }}
                >
                  Delete permanently
                </Btn>
              </div>
            ) : (
              <div className="row end">
                {!['Withdrawn', 'Rejected', 'Hired'].includes(a.status) && (
                  <Btn v="danger" onClick={() => setAsk(true)}>Withdraw / Delete</Btn>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
