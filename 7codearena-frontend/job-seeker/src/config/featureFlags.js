/**
 * Centralized UI feature & navigation visibility flags for the Job Seeker portal.
 * To re-enable "Resume Studio & ATS" across the sidebar, routes, dashboard cards,
 * footer, and AI assistant prompts, change `SHOW_RESUME_STUDIO` back to `true`.
 */
export const FEATURE_FLAGS = {
  SHOW_RESUME_STUDIO: false,
  SHOW_SIDEBAR_RECRUITER_SWITCH: false,
  // Preview mode: allow browsing Seeker/Recruiter/Admin routes and switching portals directly
  // without mandatory login (Sign In button remains available). Set to `false` when enabling login.
  // Auto mock-token session (`isLocalDevAutoSessionActive`) stays restricted to Vite `DEV` only.
  DEV_BYPASS_LOGIN_GATES: true
}

export function isDevPreviewAuthActive() {
  return Boolean(
    FEATURE_FLAGS.DEV_BYPASS_LOGIN_GATES &&
    typeof import.meta !== 'undefined' &&
    (
      import.meta.env?.DEV ||
      import.meta.env?.VITE_PREVIEW_OPEN_UI === 'true' ||
      import.meta.env?.MODE === 'production'
    )
  )
}

export function isLocalDevAutoSessionActive() {
  return Boolean(
    FEATURE_FLAGS.DEV_BYPASS_LOGIN_GATES &&
    typeof import.meta !== 'undefined' &&
    import.meta.env?.DEV
  )
}

export const HIDDEN_SEEKER_NAV = [
  ...(FEATURE_FLAGS.SHOW_RESUME_STUDIO ? [] : ['/resume-studio']),
  ...(FEATURE_FLAGS.SHOW_SIDEBAR_RECRUITER_SWITCH ? [] : ['/recruiter'])
]

export function isSeekerNavVisible(to) {
  return !HIDDEN_SEEKER_NAV.includes(to)
}
