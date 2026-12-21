import { useState, useEffect, useMemo } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Card, PageHead, Btn, Status, Empty } from '../components/UI.jsx'
import { api } from '../utils/api.js'

export default function Companies() {
  const { slug } = useParams()
  const [companies, setCompanies] = useState([])
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [verifiedOnly, setVerifiedOnly] = useState(false)
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 9

  const loadCompanies = async () => {
    setLoading(true)
    setError('')
    try {
      if (slug) {
        const res = await api.getCompanyBySlug(slug)
        setDetail(res)
      } else {
        const res = await api.getCompanies({
          page: 1,
          limit: 100,
          ...(searchQ.trim() ? { q: searchQ.trim() } : {}),
          ...(verifiedOnly ? { verified: 'true' } : {})
        })
        const list = Array.isArray(res) ? res : (res?.companies || [])
        setCompanies(list)
      }
    } catch (err) {
      setError(err.message || (slug ? 'Company profile not found.' : 'Could not load companies directory.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCompanies()
  }, [slug])

  const filteredCompanies = useMemo(() => {
    const q = searchQ.trim().toLowerCase()
    return companies.filter((c) => {
      if (verifiedOnly && !c.verified) return false
      if (q && !`${c.name || ''} ${c.industry || ''} ${c.office || ''} ${c.about || ''}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [companies, searchQ, verifiedOnly])

  const totalPages = Math.max(1, Math.ceil(filteredCompanies.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedCompanies = filteredCompanies.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  if (slug) {
    const comp = detail?.company
    const activeJobs = detail?.activeJobs || []
    const reviews = detail?.reviews || []

    return (
      <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <PageHead
          title={comp?.name || 'Company Profile'}
          sub={`${comp?.industry || 'Employer'} · ${comp?.office || 'India'} · ${activeJobs.length} Active Opening(s)`}
        >
          <Link to="/companies" className="btn">← All Companies</Link>
          <Link to={`/jobs?company=${encodeURIComponent(comp?.name || '')}`} className="btn primary">
            Filter in Find Jobs
          </Link>
        </PageHead>

        {error && (
          <Card>
            <div className="rc-badge bad" role="alert" style={{ marginBottom: 10 }}>{error}</div>
            <Link to="/companies" className="btn sm">Back to Directory</Link>
          </Card>
        )}

        {loading ? (
          <Card><p className="muted" role="status">Loading company profile...</p></Card>
        ) : comp && (
          <>
            <Card>
              <div className="row between wrap" style={{ gap: 12, marginBottom: 10 }}>
                <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
                  <strong style={{ fontSize: 18 }}>{comp.name}</strong>
                  {comp.verified && <span className="rc-badge ok">✓ Verified Employer</span>}
                  {comp.avgRating && (
                    <span className="rc-badge info">★ {comp.avgRating}/5 ({reviews.length} reviews)</span>
                  )}
                </div>
                {comp.website && (
                  <a href={comp.website} target="_blank" rel="noreferrer" className="rc-btn sm">
                    Visit Website ↗
                  </a>
                )}
              </div>
              <p className="muted" style={{ margin: '0 0 8px', fontSize: 13 }}>
                {[comp.industry, comp.size, comp.office].filter(Boolean).join(' · ')}
              </p>
              <p style={{ margin: 0, lineHeight: 1.6, fontSize: 14, color: '#334155' }}>
                {comp.about || 'Verified employer recruiting software engineering and product talent through 7CodeArena.'}
              </p>
            </Card>

            <div className="grid2">
              <Card title={`Active Open Positions (${activeJobs.length})`}>
                {activeJobs.length === 0 ? (
                  <Empty>No active public openings right now. Check back soon or create a Job Alert.</Empty>
                ) : (
                  <div className="stack" style={{ gap: 10 }}>
                    {activeJobs.map((j) => (
                      <div key={j.id} className="li">
                        <div className="grow">
                          <b>{j.title}</b>
                          <div className="muted">
                            {j.loc || j.location} · {j.mode || j.workMode} · {j.type || j.employmentType} · {j.pay}
                          </div>
                        </div>
                        <Status s={j.effectiveStatus || j.status || 'Active'} />
                        <Link to={`/jobs/${j.id}`} className="rc-btn sm primary">View Role</Link>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card
                title={`Candidate Reviews (${reviews.length})`}
                action={<Link to="/salary-insights" className="rc-btn sm">Write Review</Link>}
              >
                {reviews.length === 0 ? (
                  <Empty>No candidate reviews recorded for this company yet.</Empty>
                ) : (
                  <div className="stack" style={{ gap: 10 }}>
                    {reviews.map((r) => (
                      <article key={r.id} style={{ padding: 12, borderRadius: 10, background: '#F8FAFC', border: '1px solid #E4E7EC' }}>
                        <div className="row between items-center" style={{ marginBottom: 4 }}>
                          <strong>{r.role} · By {r.reviewerName}</strong>
                          <span className="sk-stars">★ {r.rating}/5</span>
                        </div>
                        <div style={{ fontSize: 12.5, color: '#067647' }}><strong>Pros:</strong> {r.pros}</div>
                        <div style={{ fontSize: 12.5, color: '#B42318' }}><strong>Cons:</strong> {r.cons}</div>
                        {r.interviewExperience && (
                          <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>{r.interviewExperience}</div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="rc-animate-in" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <PageHead title="Companies & Verified Employers" sub="Explore verified hiring teams, active openings, and candidate interview ratings">
        <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
          <input
            type="search"
            value={searchQ}
            onChange={(e) => { setSearchQ(e.target.value); setPage(1) }}
            placeholder="Search companies, industry, city..."
            aria-label="Search companies"
            style={{ padding: '6px 10px', borderRadius: 8, border: '1px solid #D0D5DD', fontSize: 12.5 }}
          />
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
            <input
              type="checkbox"
              checked={verifiedOnly}
              onChange={(e) => { setVerifiedOnly(e.target.checked); setPage(1) }}
            />
            Verified Only
          </label>
        </div>
      </PageHead>

      {error && (
        <div className="rc-badge bad" role="alert" style={{ padding: '8px 14px', alignSelf: 'flex-start' }}>
          {error} <Btn v="sm" onClick={loadCompanies} style={{ marginLeft: 8 }}>Retry</Btn>
        </div>
      )}

      {loading ? (
        <Card><p className="muted" role="status">Loading employers directory...</p></Card>
      ) : pagedCompanies.length === 0 ? (
        <Empty>
          No companies match your current filter.{' '}
          {(searchQ || verifiedOnly) && (
            <Btn v="sm" onClick={() => { setSearchQ(''); setVerifiedOnly(false); setPage(1) }}>Clear Filters</Btn>
          )}
        </Empty>
      ) : (
        <>
          <div className="rc-grid-2">
            {pagedCompanies.map((c) => (
              <Card key={c.slug || c.name}>
                <div className="row between items-center" style={{ gap: 8, marginBottom: 6 }}>
                  <strong style={{ fontSize: 16 }}>{c.name}</strong>
                  {c.verified && <span className="rc-badge ok">Verified</span>}
                </div>
                <div className="muted" style={{ fontSize: 12.5, marginBottom: 8 }}>
                  {[c.industry || 'Technology', c.office || 'India', c.size].filter(Boolean).join(' · ')}
                </div>
                <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
                  <span className="rc-badge primary">{c.activeJobsCount || 0} Active Jobs</span>
                  <span className="rc-badge info">
                    {c.avgRating ? `★ ${c.avgRating}/5 (${c.reviewsCount})` : `${c.reviewsCount || 0} Reviews`}
                  </span>
                </div>
                <Link to={`/companies/${c.slug}`} className="rc-btn sm primary">
                  View Company Profile →
                </Link>
              </Card>
            ))}
          </div>
          {totalPages > 1 && (
            <div className="row between items-center" style={{ fontSize: 12.5 }}>
              <span className="muted">Page {safePage} of {totalPages}</span>
              <div className="row" style={{ gap: 6 }}>
                <Btn v="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))}>Prev</Btn>
                <Btn v="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))}>Next</Btn>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
