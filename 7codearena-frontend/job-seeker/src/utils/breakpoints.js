/**
 * Shared responsive breakpoints (mobile-first) and layout mode helpers for 7CodeArena.
 * Keep CSS media queries in styles.css, recruiter-command.css, and seeker-command.css
 * aligned with these exact thresholds.
 */
import { useEffect, useState } from 'react'

export const BREAKPOINTS = Object.freeze({
  xs: 480,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280
})

/**
 * Determines sidebar presentation mode for a given viewport width:
 * - < 768px: slide-over drawer
 * - 768px..1279px: collapsed icon rail (covers half-screen laptops & tablets)
 * - >= 1280px: expanded sidebar
 */
export function getSidebarMode(width) {
  const w = Number(width)
  if (!Number.isFinite(w) || w <= 0) return 'expanded'
  if (w < BREAKPOINTS.md) return 'drawer'
  if (w < BREAKPOINTS.xl) return 'rail'
  return 'expanded'
}

/**
 * Determines Find Jobs three-zone degradation mode for a given viewport width:
 * - < 768px: single column list with full-screen mobile detail sheet + filter drawer
 * - 768px..1279px: 2-column split (list + detail) with filters in drawer
 * - >= 1280px: 3-zone desktop split (sidebar filters + list + sticky detail)
 */
export function getFindJobsMode(width) {
  const w = Number(width)
  if (!Number.isFinite(w) || w <= 0) return 'three-zone'
  if (w < BREAKPOINTS.md) return 'sheet'
  if (w < BREAKPOINTS.xl) return 'split'
  return 'three-zone'
}

export function useViewportWidth() {
  const [width, setWidth] = useState(() =>
    typeof window !== 'undefined' && Number.isFinite(window.innerWidth) ? window.innerWidth : BREAKPOINTS.xl
  )

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onResize = () => {
      if (Number.isFinite(window.innerWidth)) setWidth(window.innerWidth)
    }
    window.addEventListener('resize', onResize, { passive: true })
    return () => window.removeEventListener('resize', onResize)
  }, [])

  return width
}
