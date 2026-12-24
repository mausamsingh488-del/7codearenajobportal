import { useEffect } from 'react'

let activeScrollLocks = 0

function syncBodyScrollClass() {
  if (typeof document === 'undefined' || !document.body) return
  if (activeScrollLocks > 0) {
    document.body.classList.add('rc-scroll-locked')
  } else {
    document.body.classList.remove('rc-scroll-locked')
  }
}

/**
 * Ref-counted scroll lock for mobile drawers, sheets, and overlay modals.
 * Locks both page body (mobile/iOS) and desktop inner scroll containers via CSS class.
 */
export function useScrollLock(locked) {
  useEffect(() => {
    if (!locked) return undefined
    activeScrollLocks += 1
    syncBodyScrollClass()
    return () => {
      activeScrollLocks = Math.max(0, activeScrollLocks - 1)
      syncBodyScrollClass()
    }
  }, [locked])
}
