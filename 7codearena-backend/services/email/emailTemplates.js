import ENV from '../../config/env.js'

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '/': '&#x2F;'
}

/**
 * Strictly escapes untrusted user input for HTML templates.
 */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'/]/g, (ch) => HTML_ESCAPE_MAP[ch] || ch)
}

function safeLine(value) {
  return String(value ?? '').replace(/[\r\n]+/g, ' ').trim()
}

function buildFooterHtml(unsubscribeUrl) {
  const safeUrl = escapeHtml(unsubscribeUrl)
  return `<hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;" />
<p style="font-size:12px;color:#6b7280;">Seven Code Arena Career Platform · Manage notification preferences or <a href="${safeUrl}">unsubscribe from email alerts</a>.</p>`
}

function wrapLayout({ heading, bodyHtml, unsubscribeUrl }) {
  return `<!DOCTYPE html>
<html lang="en">
<body style="font-family:Inter,Arial,sans-serif;color:#111827;line-height:1.5;max-width:600px;margin:0 auto;padding:20px;">
  <h2 style="color:#3A0F34;margin-bottom:12px;">${escapeHtml(heading)}</h2>
  ${bodyHtml}
  ${buildFooterHtml(unsubscribeUrl)}
</body>
</html>`
}

/**
 * Renders an email template safely with HTML-escaped user inputs and an unsubscribe footer.
 */
export function renderEmailTemplate(templateName, data = {}) {
  const baseUrl = String(process.env.FRONTEND_URL || ENV.CORS_ORIGINS[0] || 'https://7codearena.com').replace(/\/$/, '')
  const unsubscribeUrl = `${baseUrl}/settings?unsubscribe=email`

  switch (templateName) {
    case 'interview_invite': {
      const candidateName = data.candidateName || 'Candidate'
      const company = data.company || 'Employer'
      const role = data.role || 'Open Role'
      const date = data.date || 'Upcoming'
      const time = data.time || 'TBD'
      const mode = data.mode || 'Video'
      const link = data.link || `${baseUrl}/interviews`
      const subject = `Interview Scheduled: ${safeLine(role)} at ${safeLine(company)}`
      const text = `Hi ${safeLine(candidateName)},\n\nYour ${safeLine(mode)} interview for ${safeLine(role)} at ${safeLine(company)} is scheduled for ${safeLine(date)} at ${safeLine(time)}.\nJoin/Details: ${safeLine(link)}\n\nManage preferences / unsubscribe: ${unsubscribeUrl}`
      const html = wrapLayout({
        heading: 'Interview Invitation',
        unsubscribeUrl,
        bodyHtml: `<p>Hi ${escapeHtml(candidateName)},</p>
<p>Your <strong>${escapeHtml(mode)}</strong> interview for <strong>${escapeHtml(role)}</strong> at <strong>${escapeHtml(company)}</strong> is scheduled for <strong>${escapeHtml(date)}</strong> at <strong>${escapeHtml(time)}</strong>.</p>
<p><a href="${escapeHtml(link)}">View Interview Details</a></p>`
      })
      return { subject, text, html, unsubscribeUrl }
    }

    case 'status_update': {
      const recipientName = data.recipientName || 'User'
      const entityLabel = data.entityLabel || 'Application'
      const status = data.status || 'Updated'
      const details = data.details || ''
      const subject = `${safeLine(entityLabel)} Update: ${safeLine(status)}`
      const text = `Hi ${safeLine(recipientName)},\n\n${safeLine(entityLabel)} status changed to "${safeLine(status)}". ${safeLine(details)}\n\nManage preferences / unsubscribe: ${unsubscribeUrl}`
      const html = wrapLayout({
        heading: `${entityLabel} Status Update`,
        unsubscribeUrl,
        bodyHtml: `<p>Hi ${escapeHtml(recipientName)},</p>
<p>${escapeHtml(entityLabel)} status has changed to <strong>${escapeHtml(status)}</strong>.</p>
${details ? `<p>${escapeHtml(details)}</p>` : ''}`
      })
      return { subject, text, html, unsubscribeUrl }
    }

    case 'job_alert_digest': {
      const recipientName = data.recipientName || 'Candidate'
      const alertTitle = data.alertTitle || 'Saved Job Alert'
      const matches = Array.isArray(data.matches) ? data.matches.slice(0, 10) : []
      const subject = `${matches.length} new job match${matches.length === 1 ? '' : 'es'} for "${safeLine(alertTitle)}"`
      const textList = matches
        .map((m) => `- ${safeLine(m.title)} at ${safeLine(m.company)} (${safeLine(m.loc || m.location || 'Remote')})`)
        .join('\n')
      const text = `Hi ${safeLine(recipientName)},\n\nNew active openings matching "${safeLine(alertTitle)}":\n${textList}\n\nExplore jobs: ${baseUrl}/jobs\nManage preferences / unsubscribe: ${unsubscribeUrl}`
      const itemsHtml = matches
        .map(
          (m) =>
            `<li><strong>${escapeHtml(m.title)}</strong> · ${escapeHtml(m.company)} (${escapeHtml(m.loc || m.location || 'Remote')})</li>`
        )
        .join('')
      const html = wrapLayout({
        heading: `Job Alert Digest: ${alertTitle}`,
        unsubscribeUrl,
        bodyHtml: `<p>Hi ${escapeHtml(recipientName)},</p>
<p>We found ${matches.length} new active opening${matches.length === 1 ? '' : 's'} matching your alert:</p>
<ul>${itemsHtml}</ul>
<p><a href="${escapeHtml(`${baseUrl}/jobs`)}">Browse Matching Jobs</a></p>`
      })
      return { subject, text, html, unsubscribeUrl }
    }

    case 'team_invite': {
      const memberName = data.memberName || 'Teammate'
      const companyName = data.companyName || 'Employer Workspace'
      const role = data.role || 'Reviewer'
      const inviterName = data.inviterName || 'Workspace Admin'
      const subject = `Team Invitation: ${safeLine(companyName)} on 7CodeArena`
      const text = `Hi ${safeLine(memberName)},\n\n${safeLine(inviterName)} invited you to join ${safeLine(companyName)} as ${safeLine(role)} on Seven Code Arena.\n\nManage preferences / unsubscribe: ${unsubscribeUrl}`
      const html = wrapLayout({
        heading: 'Recruiter Team Invitation',
        unsubscribeUrl,
        bodyHtml: `<p>Hi ${escapeHtml(memberName)},</p>
<p><strong>${escapeHtml(inviterName)}</strong> invited you to collaborate on <strong>${escapeHtml(companyName)}</strong> as <strong>${escapeHtml(role)}</strong>.</p>`
      })
      return { subject, text, html, unsubscribeUrl }
    }

    case 'verification':
    default: {
      const recipientName = data.recipientName || 'User'
      const targetName = data.targetName || 'Account'
      const status = data.status || 'Submitted'
      const subject = `Verification ${safeLine(status)}: ${safeLine(targetName)}`
      const text = `Hi ${safeLine(recipientName)},\n\nVerification status for ${safeLine(targetName)}: ${safeLine(status)}.\n\nManage preferences / unsubscribe: ${unsubscribeUrl}`
      const html = wrapLayout({
        heading: 'Account & Workspace Verification',
        unsubscribeUrl,
        bodyHtml: `<p>Hi ${escapeHtml(recipientName)},</p>
<p>Verification update for <strong>${escapeHtml(targetName)}</strong>: <strong>${escapeHtml(status)}</strong>.</p>`
      })
      return { subject, text, html, unsubscribeUrl }
    }
  }
}
