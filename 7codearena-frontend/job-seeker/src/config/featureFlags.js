/**
 * Centralized UI feature & navigation visibility flags for the Job Seeker portal.
 * To re-enable "Resume Studio & ATS" across the sidebar, routes, dashboard cards,
 * footer, and AI assistant prompts, change `SHOW_RESUME_STUDIO` back to `true`.
 */
export const FEATURE_FLAGS = {
  SHOW_RESUME_STUDIO: false,
  // Local Vite dev preview: allow opening Seeker/Recruiter/Admin UI without mandatory login while keeping Sign In available.
  // Automatically ignored in production builds (`import.meta.env.DEV === false`).
  DEV_BYPASS_LOGIN_GATES: true
}

export function isDevPreviewAuthActive() {
  return Boolean(
    FEATURE_FLAGS.DEV_BYPASS_LOGIN_GATES &&
    typeof import.meta !== 'undefined' &&
    (import.meta.env?.DEV || import.meta.env?.VITE_PREVIEW_OPEN_UI === 'true')
  )
}

export function isLocalDevAutoSessionActive() {
  return Boolean(
    FEATURE_FLAGS.DEV_BYPASS_LOGIN_GATES &&
    typeof import.meta !== 'undefined' &&
    import.meta.env?.DEV
  )
}

export const HIDDEN_SEEKER_NAV = FEATURE_FLAGS.SHOW_RESUME_STUDIO
  ? []
  : ['/resume-studio']

export function isSeekerNavVisible(to) {
  return !HIDDEN_SEEKER_NAV.includes(to)
}
