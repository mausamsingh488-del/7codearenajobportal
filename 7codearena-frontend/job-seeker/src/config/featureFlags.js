/**
 * Centralized UI feature & navigation visibility flags for the Job Seeker portal.
 * To re-enable "Resume Studio & ATS" across the sidebar, routes, dashboard cards,
 * footer, and AI assistant prompts, change `SHOW_RESUME_STUDIO` back to `true`.
 */
export const FEATURE_FLAGS = {
  SHOW_RESUME_STUDIO: false
}

export const HIDDEN_SEEKER_NAV = FEATURE_FLAGS.SHOW_RESUME_STUDIO
  ? []
  : ['/resume-studio']

export function isSeekerNavVisible(to) {
  return !HIDDEN_SEEKER_NAV.includes(to)
}
