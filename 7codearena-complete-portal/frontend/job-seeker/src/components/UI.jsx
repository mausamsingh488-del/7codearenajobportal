import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ICONS, TONE } from '../utils/data.js'

export const Icon = ({ name, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONS[name] || ''} />
  </svg>
)

export const Card = ({ title, action, children, className = '', style = {} }) => (
  <section className={'card ' + className} style={style}>
    {(title || action) && <div className="card-h"><h2>{title}</h2>{action}</div>}
    {children}
  </section>
)

export const PageHead = ({ title, sub, crumb, children }) => (
  <div className="page-head">
    <div>
      <nav aria-label="Breadcrumb" className="crumb"><Link to="/">Home</Link> / <span>{crumb || title}</span></nav>
      <h1>{title}</h1>
      <p className="muted">{sub}</p>
    </div>
    <div className="row wrap">{children}</div>
  </div>
)

const GLYPH = { ok: '✓', warn: '!', info: '●', bad: '✕', n: '○' }
export const Status = ({ s }) => {
  const t = TONE[s] || 'n'
  return <span className={'badge ' + t}><b aria-hidden="true">{GLYPH[t]}</b>{s}</span>
}

export const Badge = ({ tone = 'n', children }) => <span className={'badge ' + tone}>{children}</span>

export const Avatar = ({ name = 'User' }) => (
  <span className="avatar" aria-hidden="true">
    {name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
  </span>
)

export const Stat = ({ label, value, note, tone = 'info' }) => (
  <div className="card stat">
    <span className="muted">{label}</span>
    <strong>{value}</strong>
    {note && <span className={'note ' + tone}>{note}</span>}
  </div>
)

export const Meter = ({ label, value }) => (
  <div className="meter">
    <span>{label}</span>
    <div><i style={{ width: value + '%' }} /></div>
    <b>{value}%</b>
  </div>
)

export const Btn = ({ v = '', ...p }) => <button className={'btn ' + v} {...p} />

export const Field = ({ label, children, wide }) => (
  <label className={'field' + (wide ? ' wide' : '')}>
    <span>{label}</span>
    {children}
  </label>
)

export const Tabs = ({ items, value, onChange }) => (
  <div className="tabs" role="tablist">
    {items.map((t) => (
      <button key={t} role="tab" aria-selected={t === value} className={t === value ? 'on' : ''} onClick={() => onChange(t)}>
        {t}
      </button>
    ))}
  </div>
)

export const Progress = ({ value, label }) => (
  <div className="prog" role="progressbar" aria-valuenow={value} aria-valuemin="0" aria-valuemax="100" aria-label={label}>
    <i style={{ width: value + '%' }} />
  </div>
)

export const Toggle = ({ label, on = false }) => {
  const [v, set] = useState(on)
  return (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={v} onChange={() => set(!v)} />
    </label>
  )
}

export const Empty = ({ children }) => <p className="empty">{children}</p>

export const Modal = ({ title, onClose, children }) => {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k)
    return () => document.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="scrim" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="card-h"><h2>{title}</h2><Btn v="sm" onClick={onClose}>Close</Btn></div>
        {children}
      </div>
    </div>
  )
}

export const Table = ({ cols, rows }) => (
  <div className="tw">
    <table>
      <thead>
        <tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  </div>
)

export const Chips = ({ items, initial = [], value, onChange, single = false }) => {
  const [internal, setInternal] = useState(initial)
  const sel = value !== undefined ? value : internal
  const toggle = (item) => {
    let next
    if (single) {
      next = sel.includes(item) ? [item] : [item]
    } else {
      next = sel.includes(item) ? sel.filter((x) => x !== item) : [...sel, item]
    }
    if (value === undefined) setInternal(next)
    if (onChange) onChange(next)
  }
  return (
    <div className="row wrap">
      {items.map((i) => (
        <button
          type="button"
          key={i}
          aria-pressed={sel.includes(i)}
          className={'chip' + (sel.includes(i) ? ' on' : '')}
          onClick={() => toggle(i)}
        >
          {i}
        </button>
      ))}
    </div>
  )
}
