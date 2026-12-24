import { BREAKPOINTS, getSidebarMode } from './breakpoints.js'

/**
 * Reads persisted sidebar collapsed state safely, defaulting to expanded on
 * wide desktop (>= 1280px) and collapsed icon rail on medium viewports (768px..1279px).
 */
export function readSidebarCollapsed(storageKey) {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'true') return true
    if (saved === 'false') return false
  } catch {
    // Ignore storage access errors in restricted/SSR environments
  }

  if (typeof window !== 'undefined' && Number.isFinite(window.innerWidth)) {
    return getSidebarMode(window.innerWidth) === 'rail'
  }
  return false
}

export { BREAKPOINTS, getSidebarMode }

/**
 * Persists sidebar collapsed state in localStorage safely.
 */
export function writeSidebarCollapsed(storageKey, value) {
  try {
    localStorage.setItem(storageKey, String(Boolean(value)))
  } catch {
    // Ignore storage write errors cleanly
  }
}
