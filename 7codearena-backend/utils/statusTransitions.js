import { AppError } from './errors.js'

export const APPLICATION_TRANSITIONS = {
  Applied: [
    'Under Review', 'Screening', 'Shortlisted', 'Assessment',
    'Interview', 'Interview Scheduled', 'Selected', 'Hired', 'Rejected', 'Withdrawn'
  ],
  'Under Review': [
    'Screening', 'Shortlisted', 'Assessment',
    'Interview', 'Interview Scheduled', 'Selected', 'Hired', 'Rejected', 'Withdrawn'
  ],
  Screening: [
    'Under Review', 'Shortlisted', 'Assessment',
    'Interview', 'Interview Scheduled', 'Selected', 'Hired', 'Rejected', 'Withdrawn'
  ],
  Shortlisted: [
    'Assessment', 'Interview', 'Interview Scheduled', 'Selected', 'Hired', 'Rejected', 'Withdrawn'
  ],
  Assessment: [
    'Shortlisted', 'Interview', 'Interview Scheduled', 'Selected', 'Hired', 'Rejected', 'Withdrawn'
  ],
  Interview: [
    'Interview Scheduled', 'Shortlisted', 'Assessment', 'Selected', 'Hired', 'Rejected', 'Withdrawn'
  ],
  'Interview Scheduled': [
    'Interview', 'Selected', 'Hired', 'Rejected', 'Withdrawn'
  ],
  Selected: ['Hired', 'Rejected', 'Withdrawn'],
  Hired: [],
  Rejected: [],
  Withdrawn: []
}

export const INTERVIEW_TRANSITIONS = {
  Scheduled: ['Confirmed', 'Reschedule requested', 'Completed', 'Cancelled'],
  Confirmed: ['Reschedule requested', 'Completed', 'Cancelled'],
  'Reschedule requested': ['Scheduled', 'Confirmed', 'Completed', 'Cancelled'],
  Completed: [],
  Cancelled: []
}

export function assertValidApplicationTransition(currentStatus, nextStatus, { allowOverride = false } = {}) {
  const from = String(currentStatus || 'Applied').trim()
  const to = String(nextStatus || '').trim()
  if (!to || from.toLowerCase() === to.toLowerCase()) return to || from

  if (allowOverride) return to

  const allowed = APPLICATION_TRANSITIONS[from]
  if (!allowed) {
    return to
  }
  if (!allowed.includes(to)) {
    throw new AppError(
      `Invalid application status transition from "${from}" to "${to}".`,
      400,
      { from, to, allowed },
      'INVALID_STATUS_TRANSITION'
    )
  }
  return to
}

export function assertValidInterviewTransition(currentStatus, nextStatus, { allowOverride = false } = {}) {
  const from = String(currentStatus || 'Scheduled').trim()
  const to = String(nextStatus || '').trim()
  if (!to || from.toLowerCase() === to.toLowerCase()) return to || from

  if (allowOverride) return to

  const allowed = INTERVIEW_TRANSITIONS[from]
  if (!allowed) {
    throw new AppError(`Unknown interview status "${from}".`, 400, { from, to }, 'INVALID_STATUS_TRANSITION')
  }
  if (!allowed.includes(to)) {
    throw new AppError(
      `Invalid interview status transition from "${from}" to "${to}".`,
      400,
      { from, to, allowed },
      'INVALID_STATUS_TRANSITION'
    )
  }
  return to
}
