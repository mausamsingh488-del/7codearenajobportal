import logoIconUrl from '../assets/brand/logo-icon.png'

/**
 * Official 7CodeArena brand mark using the original unaltered logo asset
 * with preserved aspect ratio and colors across light and dark surfaces.
 */
export function BrandMark({
  size = 34,
  surface = 'light',
  alt = '',
  rounded = 9,
  className = '',
  frameless = true
}) {
  if (frameless) {
    return (
      <img
        src={logoIconUrl}
        alt={alt}
        aria-hidden={alt === '' ? 'true' : undefined}
        className={['brand-logo-img', className].filter(Boolean).join(' ')}
        style={{
          width: size,
          height: size,
          objectFit: 'contain',
          display: 'block',
          flexShrink: 0
        }}
      />
    )
  }
  const isDark = surface === 'dark'
  return (
    <span
      className={['brand-logo-wrap', className].filter(Boolean).join(' ')}
      style={{
        width: size,
        height: size,
        borderRadius: rounded,
        background: '#FFFFFF',
        border: isDark ? '1px solid rgba(255, 255, 255, 0.25)' : '1px solid #E2E8F0',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: Math.max(2, Math.round(size * 0.08)),
        flexShrink: 0,
        overflow: 'hidden'
      }}
    >
      <img
        src={logoIconUrl}
        alt={alt}
        aria-hidden={alt === '' ? 'true' : undefined}
        className="brand-logo-img"
        style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
      />
    </span>
  )
}

export function BrandLockup({
  size = 34,
  title = '7CodeArena',
  subtitle = '',
  center = false
}) {
  return (
    <span
      className="brand-lockup"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: center ? 'center' : 'flex-start',
        gap: 10,
        minWidth: 0
      }}
    >
      <BrandMark size={size} alt="" />
      <span className="rc-brand-text" style={{ textAlign: 'left' }}>
        <span className="rc-brand-name">{title}</span>
        {subtitle && <span className="rc-brand-sub">{subtitle}</span>}
      </span>
    </span>
  )
}

export default BrandMark
