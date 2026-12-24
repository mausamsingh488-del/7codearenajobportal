import { useState, useEffect, useCallback } from 'react'
import { Card, Table, Badge, Btn, Field, Modal } from '../UI.jsx'
import { api } from '../../utils/api.js'
import { AdminPagination, statusTone } from './AdminControls.jsx'

export default function AdminSupportTab({ onNotify, onRequestConfirm, onRefreshDashboard }) {
  // Support Tickets state
  const [tickets, setTickets] = useState([])
  const [tPage, setTPage] = useState(1)
  const [tTotal, setTTotal] = useState(0)
  const [tTotalPages, setTTotalPages] = useState(1)
  const [tSearch, setTSearch] = useState('')
  const [tStatus, setTStatus] = useState('All')
  const [loadingTickets, setLoadingTickets] = useState(true)
  const [activeTicket, setActiveTicket] = useState(null)
  const [ticketStatusDraft, setTicketStatusDraft] = useState('Resolved')
  const [ticketNotesDraft, setTicketNotesDraft] = useState('')

  // Fraud Reports state
  const [reports, setReports] = useState([])
  const [rPage, setRPage] = useState(1)
  const [rTotal, setRTotal] = useState(0)
  const [rTotalPages, setRTotalPages] = useState(1)
  const [rStatus, setRStatus] = useState('All')
  const [rSearch, setRSearch] = useState('')
  const [loadingReports, setLoadingReports] = useState(true)

  // FAQs Manager state
  const [faqs, setFaqs] = useState([])
  const [loadingFaqs, setLoadingFaqs] = useState(true)
  const [faqForm, setFaqForm] = useState({ category: 'General', audience: 'all', question: '', answer: '' })
  const [savingFaq, setSavingFaq] = useState(false)

  const loadTickets = useCallback(async () => {
    setLoadingTickets(true)
    try {
      const res = await api.getAdminTickets({ page: tPage, limit: 6, status: tStatus, search: tSearch })
      setTickets(res.tickets || [])
      setTTotal(res.total || 0)
      setTTotalPages(res.totalPages || 1)
    } catch (err) {
      onNotify(`Ticket load error: ${err.message}`)
    } finally {
      setLoadingTickets(false)
    }
  }, [tPage, tStatus, tSearch, onNotify])

  const loadReports = useCallback(async () => {
    setLoadingReports(true)
    try {
      const res = await api.getAdminReports({ page: rPage, limit: 6, status: rStatus, search: rSearch })
      setReports(res.reports || [])
      setRTotal(res.total || 0)
      setRTotalPages(res.totalPages || 1)
    } catch (err) {
      onNotify(`Reports load error: ${err.message}`)
    } finally {
      setLoadingReports(false)
    }
  }, [rPage, rStatus, rSearch, onNotify])

  const loadFaqs = useCallback(async () => {
    setLoadingFaqs(true)
    try {
      const res = await api.getFaqs({ includeInactive: 'true', limit: 50 })
      setFaqs(res.faqs || [])
    } catch (err) {
      onNotify(`FAQ load error: ${err.message}`)
    } finally {
      setLoadingFaqs(false)
    }
  }, [onNotify])

  useEffect(() => { loadTickets() }, [loadTickets])
  useEffect(() => { loadReports() }, [loadReports])
  useEffect(() => { loadFaqs() }, [loadFaqs])

  const handleSaveTicket = async (e) => {
    e.preventDefault()
    if (!activeTicket) return
    const id = activeTicket.id ?? activeTicket._id
    try {
      await api.updateAdminTicket(id, { status: ticketStatusDraft, adminNotes: ticketNotesDraft })
      onNotify(`Ticket ${id} updated to "${ticketStatusDraft}".`)
      setActiveTicket(null)
      loadTickets()
      onRefreshDashboard?.()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    }
  }

  const handleReportStatus = async (reportId, nextStatus) => {
    try {
      await api.updateJobReportStatus(reportId, { status: nextStatus })
      onNotify(`Report marked as "${nextStatus}".`)
      loadReports()
      onRefreshDashboard?.()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    }
  }

  const handleCreateFaq = async (e) => {
    e.preventDefault()
    if (faqForm.question.trim().length < 5 || faqForm.answer.trim().length < 5) {
      onNotify('Error: Question and answer must each be at least 5 characters.')
      return
    }
    setSavingFaq(true)
    try {
      await api.createFaq(faqForm)
      setFaqForm({ category: 'General', audience: 'all', question: '', answer: '' })
      onNotify('FAQ created and published.')
      loadFaqs()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    } finally {
      setSavingFaq(false)
    }
  }

  const handleToggleFaq = async (faq) => {
    const id = faq.id ?? faq._id
    try {
      await api.updateFaq(id, { isActive: faq.isActive === false })
      onNotify(faq.isActive === false ? 'FAQ enabled.' : 'FAQ hidden.')
      loadFaqs()
    } catch (err) {
      onNotify(`Error: ${err.message}`)
    }
  }

  const handleDeleteFaq = (faq) => {
    const id = faq.id ?? faq._id
    onRequestConfirm({
      title: 'Delete FAQ',
      message: `Remove FAQ "${faq.question}"?`,
      tone: 'danger',
      confirmLabel: 'Delete FAQ',
      onConfirm: async () => {
        try {
          await api.deleteFaq(id)
          onNotify('FAQ deleted.')
          loadFaqs()
        } catch (err) {
          onNotify(`Error: ${err.message}`)
        }
      }
    })
  }

  return (
    <div className="stack" style={{ marginTop: 12, gap: 18 }}>
      <Card title={`Support Tickets Queue (${tTotal})`}>
        <div className="row" style={{ gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <input
            type="search"
            value={tSearch}
            onChange={(e) => { setTSearch(e.target.value); setTPage(1) }}
            placeholder="Search ticket ID, subject, user email..."
            style={{ flex: 1, minWidth: 'min(200px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          />
          <select
            value={tStatus}
            onChange={(e) => { setTStatus(e.target.value); setTPage(1) }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          >
            <option value="All">All Ticket Statuses</option>
            <option value="Open">Open</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>
        </div>

        {loadingTickets ? (
          <p className="muted">Loading tickets...</p>
        ) : tickets.length === 0 ? (
          <p className="empty">No support tickets match your filter.</p>
        ) : (
          <Table
            cols={['Ticket', 'Category / Sender', 'Description', 'Status', 'Action']}
            rows={tickets.map((t) => {
              const id = t.id ?? t._id
              return [
                <div key={`tid-${id}`}>
                  <b>{t.subject}</b>
                  <div className="muted" style={{ fontSize: 11 }}>{id} · {t.date || 'Recent'}</div>
                </div>,
                <div key={`tc-${id}`} style={{ fontSize: 12 }}>
                  <div>{t.category || 'General'}</div>
                  <span className="muted">{t.userEmail || t.role || 'User'}</span>
                </div>,
                <div key={`td-${id}`} style={{ fontSize: 12, maxWidth: 280 }}>
                  <div>{t.desc || t.details || '—'}</div>
                  {t.adminNotes && <div style={{ color: '#0B557A', marginTop: 3 }}>Note: {t.adminNotes}</div>}
                </div>,
                <Badge key={`ts-${id}`} tone={statusTone(t.status || 'Open')}>{t.status || 'Open'}</Badge>,
                <Btn
                  key={`ta-${id}`}
                  v="sm primary"
                  onClick={() => {
                    setActiveTicket(t)
                    setTicketStatusDraft(t.status || 'Resolved')
                    setTicketNotesDraft(t.adminNotes || '')
                  }}
                >
                  Respond
                </Btn>
              ]
            })}
          />
        )}
        <AdminPagination page={tPage} totalPages={tTotalPages} total={tTotal} onPageChange={setTPage} />
      </Card>

      <Card title={`Fraud & Reported Jobs Queue (${rTotal})`}>
        <div className="row" style={{ gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
          <input
            type="search"
            value={rSearch}
            onChange={(e) => { setRSearch(e.target.value); setRPage(1) }}
            placeholder="Search reported job, company, reason..."
            style={{ flex: 1, minWidth: 'min(200px, 100%)', padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          />
          <select
            value={rStatus}
            onChange={(e) => { setRStatus(e.target.value); setRPage(1) }}
            style={{ padding: '7px 10px', borderRadius: 8, border: '1px solid #D0D5DD' }}
          >
            <option value="All">All Report Statuses</option>
            <option value="Under Review">Under Review</option>
            <option value="Resolved">Resolved</option>
            <option value="Dismissed">Dismissed</option>
          </select>
        </div>

        {loadingReports ? (
          <p className="muted">Loading fraud reports...</p>
        ) : reports.length === 0 ? (
          <p className="empty">No fraud or scam reports found.</p>
        ) : (
          <Table
            cols={['Reported Job', 'Reason & Details', 'Status', 'Moderation']}
            rows={reports.map((report) => [
              <div key={`rj-${report.id}`}>
                <b>{report.jobTitle || `Job #${report.jobId}`}</b>
                <div className="muted" style={{ fontSize: 11.5 }}>{report.company || 'Employer'}</div>
              </div>,
              <div key={`rr-${report.id}`} style={{ fontSize: 12 }}>
                <b>{report.reason}</b>
                <div className="muted">{report.details || '—'}</div>
              </div>,
              <Badge key={`rs-${report.id}`} tone={statusTone(report.status || 'Under Review')}>{report.status || 'Under Review'}</Badge>,
              <div key={`ra-${report.id}`} className="row" style={{ gap: 6 }}>
                {report.status !== 'Resolved' && (
                  <Btn v="sm primary" onClick={() => handleReportStatus(report.id, 'Resolved')}>Resolve</Btn>
                )}
                {report.status !== 'Dismissed' && (
                  <Btn v="sm" onClick={() => handleReportStatus(report.id, 'Dismissed')}>Dismiss</Btn>
                )}
              </div>
            ])}
          />
        )}
        <AdminPagination page={rPage} totalPages={rTotalPages} total={rTotal} onPageChange={setRPage} />
      </Card>

      <Card title={`FAQs Management (${faqs.length})`}>
        <form onSubmit={handleCreateFaq} className="form" style={{ marginBottom: 16 }}>
          <Field label="Category">
            <input value={faqForm.category} onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })} />
          </Field>
          <Field label="Audience">
            <select value={faqForm.audience} onChange={(e) => setFaqForm({ ...faqForm, audience: e.target.value })}>
              <option value="all">All Users</option>
              <option value="seeker">Job Seekers</option>
              <option value="recruiter">Recruiters</option>
            </select>
          </Field>
          <Field label="Question" wide>
            <input
              value={faqForm.question}
              onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
              placeholder="Enter clear FAQ question..."
              required
            />
          </Field>
          <Field label="Answer" wide>
            <textarea
              rows="2"
              value={faqForm.answer}
              onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
              placeholder="Provide concise answer..."
              required
            />
          </Field>
          <div className="wide row end">
            <Btn type="submit" v="primary" disabled={savingFaq}>
              {savingFaq ? 'Publishing...' : 'Add FAQ'}
            </Btn>
          </div>
        </form>

        {loadingFaqs ? (
          <p className="muted">Loading FAQs...</p>
        ) : faqs.length === 0 ? (
          <p className="empty">No FAQs configured yet.</p>
        ) : (
          <Table
            cols={['Category / Audience', 'Question & Answer', 'Visibility', 'Actions']}
            rows={faqs.map((faq) => {
              const id = faq.id ?? faq._id
              return [
                <div key={`fc-${id}`} style={{ fontSize: 12 }}>
                  <b>{faq.category || 'General'}</b>
                  <div className="muted">{faq.audience || 'all'}</div>
                </div>,
                <div key={`fq-${id}`} style={{ fontSize: 12 }}>
                  <b>{faq.question}</b>
                  <div className="muted" style={{ marginTop: 2 }}>{faq.answer}</div>
                </div>,
                <Badge key={`fv-${id}`} tone={faq.isActive === false ? 'warn' : 'ok'}>
                  {faq.isActive === false ? 'Hidden' : 'Published'}
                </Badge>,
                <div key={`fa-${id}`} className="row" style={{ gap: 6 }}>
                  <Btn v="sm" onClick={() => handleToggleFaq(faq)}>
                    {faq.isActive === false ? 'Show' : 'Hide'}
                  </Btn>
                  <Btn v="sm danger" onClick={() => handleDeleteFaq(faq)}>Delete</Btn>
                </div>
              ]
            })}
          />
        )}
      </Card>

      {activeTicket && (
        <Modal title={`Manage Ticket · ${activeTicket.id}`} onClose={() => setActiveTicket(null)}>
          <form onSubmit={handleSaveTicket} className="stack" style={{ gap: 12 }}>
            <div className="muted" style={{ fontSize: 12.5 }}>
              <strong>{activeTicket.subject}</strong> — {activeTicket.desc || activeTicket.details}
            </div>
            <Field label="Ticket Status">
              <select value={ticketStatusDraft} onChange={(e) => setTicketStatusDraft(e.target.value)}>
                <option value="Open">Open</option>
                <option value="In Progress">In Progress</option>
                <option value="Resolved">Resolved</option>
                <option value="Closed">Closed</option>
              </select>
            </Field>
            <Field label="Admin Resolution Note" wide>
              <textarea
                rows="3"
                value={ticketNotesDraft}
                onChange={(e) => setTicketNotesDraft(e.target.value)}
                placeholder="Write internal or resolution notes..."
              />
            </Field>
            <div className="row end" style={{ gap: 8 }}>
              <Btn type="button" onClick={() => setActiveTicket(null)}>Cancel</Btn>
              <Btn type="submit" v="primary">Save Update</Btn>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
