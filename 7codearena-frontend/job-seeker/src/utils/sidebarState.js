/**
 * Reads persisted sidebar collapsed state safely, defaulting to expanded on
 * desktop (> 1200px) and collapsed icon rail on tablet (981px..1200px).
 */
export function readSidebarCollapsed(storageKey) {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'true') return true
    if (saved === 'false') return false
  } catch {
    // Ignore storage access errors in restricted/SSR environments
  }

  if (typeof window !== 'undefined' && window.innerWidth >= 981 && window.innerWidth <= 1200) {
    return true
  }
  return false
}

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
