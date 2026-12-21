import { useState, useEffect } from 'react'
import { api } from '../utils/api.js'
import { RIcon } from '../components/recruiter/RecruiterIcons.jsx'

function formatINR(num) {
  if (!num) return '—'
  if (num >= 100000) return `₹${(num / 100000).toFixed(1)} LPA`
  return `₹${num.toLocaleString('en-IN')}`
}

export default function SalaryAndReviews() {
  const [insights, setInsights] = useState(null)
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [companyFilter, setCompanyFilter] = useState('All')
  const [difficultyFilter, setDifficultyFilter] = useState('All')
  const [reviewSearch, setReviewSearch] = useState('')
  const [reviewPage, setReviewPage] = useState(1)
  const REVIEWS_PER_PAGE = 6
  const [tab, setTab] = useState('salary') // 'salary' | 'reviews'
  const [showReviewForm, setShowReviewForm] = useState(false)
  const [toast, setToast] = useState('')
  const [form, setForm] = useState({
    company: 'Northwind Labs',
    role: 'Frontend Engineer',
    rating: 5,
    reviewerName: '',
    pros: '',
    cons: '',
    interviewDifficulty: 'Moderate',
    interviewExperience: '',
    offerStatus: 'Interviewed'
  })

  const loadAll = async () => {
    setLoading(true)
    try {
      const [ins, rev] = await Promise.allSettled([
        api.getSalaryInsights(),
        api.getReviews(companyFilter)
      ])
      if (ins.status === 'fulfilled' && ins.value) setInsights(ins.value)
      if (rev.status === 'fulfilled') {
        const revList = Array.isArray(rev.value) ? rev.value : (rev.value?.reviews || [])
        setReviews(revList)
      }
      if (ins.status === 'rejected' && rev.status === 'rejected') {
        setLoadError('Could not load salary benchmarks or company reviews.')
      } else {
        setLoadError('')
      }
    } catch (err) {
      setLoadError(err.message || 'Could not load salary data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [companyFilter])

  const handleSubmitReview = async (e) => {
    e.preventDefault()
    if (!api.getAuthToken?.()) {
      setToast('Error submitting review: Please sign in first.')
      return
    }
    try {
      const created = await api.createReview({
        ...form,
        rating: Number(form.rating),
        reviewerName: form.reviewerName || '7CodeArena Candidate'
      })
      setReviews(prev => [created, ...prev])
      setShowReviewForm(false)
      setForm({ ...form, pros: '', cons: '', interviewExperience: '' })
      setToast('Thank you! Your company review and interview experience has been published.')
      setTimeout(() => setToast(''), 4000)
    } catch (err) {
      setToast(`Error submitting review: ${err.message}`)
    }
  }

  const maxCat = Math.max(1, ...(insights?.byCategory || []).map(c => c.avgAnnual))
  const maxCity = Math.max(1, ...(insights?.byCity || []).map(c => c.avgAnnual))
  const companies = ['All', ...new Set(reviews.map(r => r.company).filter(Boolean))]
  const filteredReviews = reviews.filter(r => {
    if (difficultyFilter !== 'All' && String(r.interviewDifficulty || '') !== difficultyFilter) return false
    const q = reviewSearch.trim().toLowerCase()
    if (q && !`${r.company || ''} ${r.role || ''} ${r.pros || ''} ${r.cons || ''} ${r.interviewExperience || ''}`.toLowerCase().includes(q)) return false
    return true
  })
  const totalReviewPages = Math.max(1, Math.ceil(filteredReviews.length / REVIEWS_PER_PAGE))
  const safeReviewPage = Math.min(reviewPage, totalReviewPages)
  const pagedReviews = filteredReviews.slice((safeReviewPage - 1) * REVIEWS_PER_PAGE, safeReviewPage * REVIEWS_PER_PAGE)
  const avgRating = filteredReviews.length
    ? (filteredReviews.reduce((s, r) => s + Number(r.rating || 0), 0) / filteredReviews.length).toFixed(1)
    : '—'

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="rc-welcome">
        <div>
          <span className="rc-welcome-eyebrow"><RIcon name="chart" size={12} /> Compensation &amp; Culture Intelligence</span>
          <h1>Salary Insights &amp; Company Reviews</h1>
          <p>Compare verified salary &amp; stipend benchmarks across roles and cities, and read real candidate interview experiences.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className={`rc-btn sm ${tab === 'salary' ? 'primary' : ''}`} onClick={() => setTab('salary')}>
            Salary &amp; Stipend Insights
          </button>
          <button type="button" className={`rc-btn sm ${tab === 'reviews' ? 'primary' : ''}`} onClick={() => setTab('reviews')}>
            Company Reviews ({reviews.length})
          </button>
        </div>
      </div>

      {loadError && <div className="rc-badge bad" role="alert" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>{loadError}</div>}
      {loading && <div className="rc-badge info" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>Loading salary insights and reviews...</div>}
      {toast && <div className={`rc-badge ${toast.startsWith('Error') ? 'bad' : 'ok'}`} role="status" style={{ alignSelf: 'flex-start', padding: '7px 14px' }}>{toast}</div>}

      {tab === 'salary' && (
        <>
          <section className="rc-kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
            <div className="rc-kpi-card">
              <span className="rc-kpi-label">Jobs Analyzed</span>
              <div className="rc-kpi-val">{insights?.summary?.jobsAnalyzed || 0}</div>
              <div className="rc-kpi-meta">Live portal postings</div>
            </div>
            <div className="rc-kpi-card">
              <span className="rc-kpi-label">Avg Full-Time Pay</span>
              <div className="rc-kpi-val">{formatINR(insights?.summary?.avgFullTimeAnnual)}</div>
              <div className="rc-kpi-meta">Annual compensation</div>
            </div>
            <div className="rc-kpi-card">
              <span className="rc-kpi-label">Avg Internship Stipend</span>
              <div className="rc-kpi-val">{insights?.summary?.avgMonthlyStipend ? `₹${insights.summary.avgMonthlyStipend.toLocaleString('en-IN')}/mo` : '—'}</div>
              <div className="rc-kpi-meta">Monthly stipend</div>
            </div>
            <div className="rc-kpi-card">
              <span className="rc-kpi-label">Highest Package</span>
              <div className="rc-kpi-val">{formatINR(insights?.summary?.highestAnnual)}</div>
              <div className="rc-kpi-meta">Top benchmark</div>
            </div>
          </section>

          <div className="rc-grid-2">
            <section className="rc-card">
              <h2 className="rc-card-title">Average Compensation by Role Category</h2>
              {(insights?.byCategory || []).map(item => (
                <div key={item.label} className="sk-salary-row">
                  <div>
                    <strong style={{ fontSize: 13 }}>{item.label}</strong>
                    <div style={{ fontSize: 11, color: '#667085' }}>{item.count} opening(s)</div>
                  </div>
                  <div className="sk-progress-track">
                    <div className="sk-progress-fill" style={{ width: `${Math.round((item.avgAnnual / maxCat) * 100)}%` }} />
                  </div>
                  <strong style={{ textAlign: 'right', color: '#3A0F34' }}>{formatINR(item.avgAnnual)}</strong>
                </div>
              ))}
            </section>

            <section className="rc-card">
              <h2 className="rc-card-title">Average Compensation by City</h2>
              {(insights?.byCity || []).map(item => (
                <div key={item.label} className="sk-salary-row">
                  <div>
                    <strong style={{ fontSize: 13 }}>{item.label}</strong>
                    <div style={{ fontSize: 11, color: '#667085' }}>{item.count} opening(s)</div>
                  </div>
                  <div className="sk-progress-track">
                    <div className="sk-progress-fill accent" style={{ width: `${Math.round((item.avgAnnual / maxCity) * 100)}%` }} />
                  </div>
                  <strong style={{ textAlign: 'right', color: '#0B557A' }}>{formatINR(item.avgAnnual)}</strong>
                </div>
              ))}
            </section>
          </div>
        </>
      )}

      {tab === 'reviews' && (
        <>
          <section className="rc-card">
            <div className="rc-card-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <h2 className="rc-card-title">Company Ratings &amp; Interview Experiences</h2>
                <span className="rc-badge ok">★ {avgRating} Avg Rating</span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="search"
                  value={reviewSearch}
                  onChange={e => { setReviewSearch(e.target.value); setReviewPage(1) }}
                  placeholder="Search reviews..."
                  aria-label="Search reviews"
                  className="inline"
                />
                <select
                  value={companyFilter}
                  onChange={e => { setCompanyFilter(e.target.value); setReviewPage(1) }}
                  className="inline"
                  aria-label="Filter reviews by company"
                >
                  {companies.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <select
                  value={difficultyFilter}
                  onChange={e => { setDifficultyFilter(e.target.value); setReviewPage(1) }}
                  className="inline"
                  aria-label="Filter reviews by interview difficulty"
                >
                  <option value="All">All Difficulty</option>
                  <option value="Easy">Easy</option>
                  <option value="Moderate">Moderate</option>
                  <option value="Hard">Hard</option>
                </select>
                <button type="button" className="rc-btn sm primary" onClick={() => setShowReviewForm(!showReviewForm)}>
                  {showReviewForm ? 'Close Form' : '+ Add Review & Interview Experience'}
                </button>
              </div>
            </div>

            {showReviewForm && (
              <form onSubmit={handleSubmitReview} className="form" style={{ padding: 14, background: '#F6F8FA', borderRadius: 10, border: '1px solid #DDE3E8' }}>
                <label className="field">
                  <span>Company Name</span>
                  <input value={form.company} onChange={e => setForm({ ...form, company: e.target.value })} required />
                </label>
                <label className="field">
                  <span>Role Interviewed / Worked</span>
                  <input value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} required />
                </label>
                <label className="field">
                  <span>Rating (1–5)</span>
                  <select value={form.rating} onChange={e => setForm({ ...form, rating: Number(e.target.value) })}>
                    <option value="5">5 - Excellent</option>
                    <option value="4">4 - Good</option>
                    <option value="3">3 - Average</option>
                    <option value="2">2 - Below Average</option>
                    <option value="1">1 - Poor</option>
                  </select>
                </label>
                <label className="field">
                  <span>Interview Difficulty</span>
                  <select value={form.interviewDifficulty} onChange={e => setForm({ ...form, interviewDifficulty: e.target.value })}>
                    <option value="Easy">Easy</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Hard">Hard</option>
                  </select>
                </label>
                <label className="field">
                  <span>Your Name (or Anonymous)</span>
                  <input value={form.reviewerName} onChange={e => setForm({ ...form, reviewerName: e.target.value })} placeholder="e.g. Aarav M." />
                </label>
                <label className="field">
                  <span>Outcome</span>
                  <select value={form.offerStatus} onChange={e => setForm({ ...form, offerStatus: e.target.value })}>
                    <option value="Accepted Offer">Accepted Offer</option>
                    <option value="Received Offer">Received Offer</option>
                    <option value="Interviewed">Interviewed</option>
                  </select>
                </label>
                <label className="field wide">
                  <span>Pros</span>
                  <input value={form.pros} onChange={e => setForm({ ...form, pros: e.target.value })} placeholder="Culture, mentorship, tech stack..." required />
                </label>
                <label className="field wide">
                  <span>Cons</span>
                  <input value={form.cons} onChange={e => setForm({ ...form, cons: e.target.value })} placeholder="Work pace, process..." required />
                </label>
                <label className="field wide">
                  <span>Interview Experience &amp; Rounds</span>
                  <textarea rows="3" value={form.interviewExperience} onChange={e => setForm({ ...form, interviewExperience: e.target.value })} placeholder="Describe rounds, coding questions, and tips..." required />
                </label>
                <div className="wide" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="rc-btn sm" onClick={() => setShowReviewForm(false)}>Cancel</button>
                  <button type="submit" className="rc-btn sm primary">Publish Review</button>
                </div>
              </form>
            )}

            {filteredReviews.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: '#667085', fontSize: 13 }}>
                No company reviews match the selected filters.
              </div>
            ) : (
              <>
                <div className="rc-grid-2">
                  {pagedReviews.map(r => (
                    <article key={r.id} className="rc-cand-card">
                      <div className="rc-cand-top">
                        <div>
                          <strong style={{ fontSize: 15 }}>{r.company}</strong>
                          <div style={{ fontSize: 12, color: '#667085' }}>{r.role} · By {r.reviewerName}</div>
                        </div>
                        <span className="sk-stars">★ {r.rating}/5</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span className="rc-badge info">Difficulty: {r.interviewDifficulty}</span>
                        <span className="rc-badge ok">{r.offerStatus}</span>
                      </div>
                      <div style={{ fontSize: 12.5 }}>
                        <strong style={{ color: '#067647' }}>Pros:</strong> {r.pros}
                      </div>
                      <div style={{ fontSize: 12.5 }}>
                        <strong style={{ color: '#B42318' }}>Cons:</strong> {r.cons}
                      </div>
                      <div style={{ fontSize: 12.5, padding: 9, borderRadius: 8, background: '#F6F8FA', border: '1px solid #DDE3E8' }}>
                        <strong>Interview Experience:</strong> {r.interviewExperience}
                      </div>
                    </article>
                  ))}
                </div>
                {totalReviewPages > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, fontSize: 12 }}>
                    <span className="muted">Page {safeReviewPage} of {totalReviewPages}</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="rc-btn sm" disabled={safeReviewPage <= 1} onClick={() => setReviewPage(p => Math.max(1, p - 1))}>Prev</button>
                      <button type="button" className="rc-btn sm" disabled={safeReviewPage >= totalReviewPages} onClick={() => setReviewPage(p => Math.min(totalReviewPages, p + 1))}>Next</button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  )
}
