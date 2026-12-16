import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { RIcon } from './RecruiterIcons.jsx'

const CATEGORY_LABELS = {
  all: 'All',
  interview: 'Interviews',
  review: 'Pending Reviews',
  assessment: 'Assessments',
  expiry: 'Expiry Alerts'
}

export default function UpcomingActivitiesCard({ activities = [], interviews = [], basePath = '/recruiter' }) {
  const [filter, setFilter] = useState('all')
  const [selectedDayIndex, setSelectedDayIndex] = useState(0)

  const calendarDays = useMemo(() => {
    const today = new Date()
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today)
      d.setDate(today.getDate() + i)
      const hasInterviews = i === 0 ? interviews.length > 0 : i === 1
      return {
        idx: i,
        name: i === 0 ? 'Today' : names[d.getDay()],
        dateNum: d.getDate(),
        hasEvent: hasInterviews || activities.length > i
      }
    })
  }, [interviews.length, activities.length])

  const filtered = activities.filter(a => filter === 'all' || a.category === filter)

  return (
    <section className="rc-card" aria-label="Upcoming Activities">
      <div className="rc-card-head">
        <div className="rc-card-title-wrap">
          <RIcon name="calendar" size={18} />
          <div>
            <h2 className="rc-card-title">Upcoming Activities & Schedule</h2>
            <div className="rc-card-sub">Interviews, pending reviews, assessment deadlines & expiry alerts</div>
          </div>
        </div>
        <Link to={`${basePath}/interviews`} className="rc-btn sm">Open Calendar</Link>
      </div>

      {/* Interactive 7-day calendar strip */}
      <div className="rc-cal-strip" role="listbox" aria-label="7-day schedule preview">
        {calendarDays.map((day) => (
          <button
            key={day.idx}
            type="button"
            role="option"
            aria-selected={selectedDayIndex === day.idx}
            className={`rc-cal-day ${selectedDayIndex === day.idx ? 'active' : ''}`}
            onClick={() => setSelectedDayIndex(day.idx)}
          >
            <div className="rc-cal-day-name">{day.name}</div>
            <div className="rc-cal-day-num">{day.dateNum}</div>
            {day.hasEvent && <div className="rc-cal-dot" />}
          </button>
        ))}
      </div>

      {/* Category Filter Pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`rc-btn sm ${filter === k ? 'primary' : ''}`}
            onClick={() => setFilter(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Activity Feed */}
      {filtered.length === 0 ? (
        <div style={{ padding: 20, textAlign: 'center', color: '#667085', fontSize: 13 }}>
          No activities in this category right now.
        </div>
      ) : (
        <div className="rc-activity-list">
          {filtered.slice(0, 6).map((act) => {
            const targetPath = `${basePath}${act.route || '/interviews'}`
            return (
              <Link key={act.id} to={targetPath} className="rc-activity-item">
                <span className="rc-activity-time">{act.time}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 650, fontSize: 13, color: '#101828', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {act.title}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#667085' }}>
                    {act.subtitle} · {act.date}
                  </div>
                </div>
                <span className={`rc-badge ${act.category === 'expiry' ? 'warn' : act.category === 'review' ? 'info' : 'primary'}`}>
                  {act.badge}
                </span>
              </Link>
            )
          })}
        </div>
      )}
    </section>
  )
}
