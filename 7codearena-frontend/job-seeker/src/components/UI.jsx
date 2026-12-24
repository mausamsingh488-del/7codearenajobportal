import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ICONS, TONE } from '../utils/data.js'
import { useScrollLock } from '../utils/scrollLock.js'

const STATUS_GLYPHS = { ok: '✓', warn: '!', info: '●', bad: '✕', n: '○' }

/* --- Typography & Status Primitives --- */

export const Icon = ({ name, size = 18 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={ICONS[name] || ''} />
  </svg>
)

export const Status = ({ s }) => {
  const toneKey = TONE[s] || 'n'
  return (
    <span className={'badge ' + toneKey}>
      <b aria-hidden="true">{STATUS_GLYPHS[toneKey]}</b>
      {s}
    </span>
  )
}

export const Badge = ({ tone = 'n', className = '', children, ...props }) => (
  <span className={['badge', tone, className].filter(Boolean).join(' ')} {...props}>
    {children}
  </span>
)

export const Avatar = ({ name = 'User' }) => (
  <span className="avatar" aria-hidden="true">
    {name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()}
  </span>
)

export const Btn = ({ v = '', className = '', ...props }) => (
  <button className={['btn', v, className].filter(Boolean).join(' ')} {...props} />
)

export const Empty = ({ children }) => <p className="empty">{children}</p>

/* --- Layout & Summary Containers --- */

export const Card = ({ title, action, children, className = '', style = {} }) => (
  <section className={'card ' + className} style={style}>
    {(title || action) && (
      <div className="card-h">
        <h2>{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
)

export const PageHead = ({ title, sub, crumb, children }) => (
  <div className="page-head">
    <div>
      <nav aria-label="Breadcrumb" className="crumb">
        <Link to="/">Home</Link> / <span>{crumb || title}</span>
      </nav>
      <h1>{title}</h1>
      <p className="muted">{sub}</p>
    </div>
    <div className="row wrap">{children}</div>
  </div>
)

export const Stat = ({ label, value, note, tone = 'info' }) => (
  <div className="card stat">
    <span className="muted">{label}</span>
    <strong>{value}</strong>
    {note && <span className={'note ' + tone}>{note}</span>}
  </div>
)

/* --- Interactive Form, Tab & Progress Controls --- */

export const Meter = ({ label, value }) => (
  <div className="meter">
    <span>{label}</span>
    <div>
      <i style={{ width: value + '%' }} />
    </div>
    <b>{value}%</b>
  </div>
)

export const Field = ({ label, children, wide }) => (
  <label className={'field' + (wide ? ' wide' : '')}>
    <span>{label}</span>
    {children}
  </label>
)

export const Tabs = ({ items, value, onChange }) => (
  <div className="tabs" role="tablist">
    {items.map((tabLabel) => (
      <button
        key={tabLabel}
        role="tab"
        aria-selected={tabLabel === value}
        className={tabLabel === value ? 'on' : ''}
        onClick={() => onChange(tabLabel)}
      >
        {tabLabel}
      </button>
    ))}
  </div>
)

export const Progress = ({ value, label }) => (
  <div
    className="prog"
    role="progressbar"
    aria-valuenow={value}
    aria-valuemin="0"
    aria-valuemax="100"
    aria-label={label}
  >
    <i style={{ width: value + '%' }} />
  </div>
)

export const Toggle = ({ label, on = false, checked: controlledChecked, onChange, disabled = false }) => {
  const [internalChecked, setInternalChecked] = useState(on)
  const isControlled = controlledChecked !== undefined
  const isChecked = isControlled ? Boolean(controlledChecked) : internalChecked

  const handleToggle = () => {
    if (disabled) return
    const next = !isChecked
    if (!isControlled) setInternalChecked(next)
    if (onChange) onChange(next)
  }

  return (
    <label className="toggle" style={disabled ? { opacity: 0.65, cursor: 'not-allowed' } : undefined}>
      <span>{label}</span>
      <input
        type="checkbox"
        role="switch"
        disabled={disabled}
        checked={isChecked}
        onChange={handleToggle}
      />
    </label>
  )
}

export const Chips = ({ items, initial = [], value, onChange, single = false }) => {
  const [internalSelected, setInternalSelected] = useState(initial)
  const selectedItems = value !== undefined ? value : internalSelected

  const toggleItem = (item) => {
    const nextItems = single
      ? [item]
      : selectedItems.includes(item)
        ? selectedItems.filter((existing) => existing !== item)
        : [...selectedItems, item]

    if (value === undefined) setInternalSelected(nextItems)
    if (onChange) onChange(nextItems)
  }

  return (
    <div className="row wrap">
      {items.map((item) => {
        const isSelected = selectedItems.includes(item)
        return (
          <button
            type="button"
            key={item}
            aria-pressed={isSelected}
            className={'chip' + (isSelected ? ' on' : '')}
            onClick={() => toggleItem(item)}
          >
            {item}
          </button>
        )
      })}
    </div>
  )
}

export const Table = ({ cols, rows }) => (
  <div className="tw">
    <table>
      <thead>
        <tr>
          {cols.map((col) => (
            <th key={col}>{col}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {row.map((cell, cellIndex) => (
              <td key={cellIndex}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

/* --- Overlay Modal --- */

export const Modal = ({ title, onClose, children }) => {
  useScrollLock(true)

  useEffect(() => {
    const handleEscapeKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleEscapeKey)
    return () => document.removeEventListener('keydown', handleEscapeKey)
  }, [onClose])

  return (
    <div className="scrim" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="card-h">
          <h2>{title}</h2>
          <Btn v="sm" onClick={onClose}>
            Close
          </Btn>
        </div>
        {children}
      </div>
    </div>
  )
}
