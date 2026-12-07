import { useNavigate } from 'react-router-dom'
import { RIcon } from './RecruiterIcons.jsx'

export default function HiringFunnel({ funnel = [], basePath = '/recruiter' }) {
  const navigate = useNavigate()

  const stages = funnel.length
    ? funnel
    : [
        { stage: 'Applied', filterKey: 'All', count: 0, conversionRate: 0, dropOffRate: 0 },
        { stage: 'Screening', filterKey: 'Under review', count: 0, conversionRate: 0, dropOffRate: 0 },
        { stage: 'Assessment', filterKey: 'All', count: 0, conversionRate: 0, dropOffRate: 0 },
        { stage: 'Interview', filterKey: 'Shortlisted', count: 0, conversionRate: 0, dropOffRate: 0 },
        { stage: 'Selected', filterKey: 'Shortlisted', count: 0, conversionRate: 0, dropOffRate: 0 },
        { stage: 'Hired', filterKey: 'Hired', count: 0, conversionRate: 0, dropOffRate: 0 }
      ]

  const stageOpacities = [1, 0.88, 0.76, 0.64, 0.52, 0.42]

  const handleStageClick = (item) => {
    const q = item.filterKey && item.filterKey !== 'All' ? `?stage=${encodeURIComponent(item.filterKey)}` : ''
    if (item.stage === 'Assessment') {
      navigate(`${basePath}/assessments`)
    } else if (item.stage === 'Interview') {
      navigate(`${basePath}/interviews`)
    } else {
      navigate(`${basePath}/applicants${q}`)
    }
  }

  return (
    <section className="rc-card" aria-label="Visual Hiring Funnel">
      <div className="rc-card-head">
        <div className="rc-card-title-wrap">
          <RIcon name="pipeline" size={18} />
          <div>
            <h2 className="rc-card-title">Hiring Funnel</h2>
            <div className="rc-card-sub">Stage-wise conversion, progress & drop-off · Click any stage to inspect</div>
          </div>
        </div>
        <span className="rc-badge primary">6 Stages</span>
      </div>

      <div className="rc-funnel-list">
        {stages.map((item, idx) => (
          <button
            key={item.stage}
            type="button"
            className="rc-funnel-row"
            onClick={() => handleStageClick(item)}
            title={`Filter applicants by ${item.stage}`}
          >
            <div className="rc-funnel-stage">
              <strong>{item.stage}</strong>
              <span>{item.count} candidate{item.count === 1 ? '' : 's'}</span>
            </div>

            <div className="rc-funnel-track" aria-hidden="true">
              <div
                className="rc-funnel-bar"
                style={{
                  width: `${Math.max(item.conversionRate || 0, item.count > 0 ? 8 : 0)}%`,
                  background: idx === stages.length - 1 ? '#067647' : '#3A0F34',
                  opacity: idx === stages.length - 1 ? 1 : stageOpacities[idx]
                }}
              />
            </div>

            <div className="rc-funnel-metrics">
              <span className="rc-badge info">{item.conversionRate}% conv</span>
              {idx > 0 && (
                <span className="rc-badge" style={{ fontSize: 10.5 }}>
                  -{item.dropOffRate}% drop
                </span>
              )}
            </div>
          </button>
        ))}
      </div>
    </section>
  )
}
