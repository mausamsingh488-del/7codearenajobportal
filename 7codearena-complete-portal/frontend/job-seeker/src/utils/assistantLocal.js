import { api } from '../api.js'

/**
 * Extract readable text from an uploaded file for lightweight in-browser analysis.
 */
export async function readUploadedFile(file) {
  const name = file.name || 'document'
  const sizeKb = Math.max(1, Math.round(file.size / 1024))
  const lower = name.toLowerCase()
  const isTextLike =
    file.type.startsWith('text/') ||
    /\.(txt|md|json|csv|js|jsx|ts|tsx|py|java|html|css|xml|yaml|yml)$/i.test(lower)

  if (isTextLike) {
    const raw = await file.text()
    const clean = raw.replace(/\s+/g, ' ').trim().slice(0, 1200)
    return {
      name,
      sizeKb,
      type: file.type || 'text',
      excerpt: clean,
      readable: clean.length > 0,
    }
  }

  return {
    name,
    sizeKb,
    type: file.type || 'binary',
    excerpt: '',
    readable: false,
  }
}

/**
 * Local fallback responder used ONLY when Netlify Functions are unavailable
 * (e.g., plain `vite` dev server on localhost without `netlify dev`).
 */
export async function getLocalPortalReply({ text, mode, portalData = {}, attachment }) {
  const lower = text.toLowerCase()
  const jobs = Array.isArray(portalData.jobs) ? portalData.jobs : []
  const apps = Array.isArray(portalData.apps) ? portalData.apps : []
  const saved = Array.isArray(portalData.saved) ? portalData.saved : []
  const candidates = Array.isArray(portalData.candidates) ? portalData.candidates : []
  const profile = portalData.profile || {}

  // Attachment summary helper
  if (attachment && (lower.includes('resume') || lower.includes('file') || lower.includes('ats') || lower.includes('analy'))) {
    if (attachment.readable && attachment.excerpt) {
      const keywords = ['react', 'node', 'javascript', 'typescript', 'python', 'sql', 'mongodb', 'aws', 'docker', 'git', 'java', 'api']
      const found = keywords.filter((k) => attachment.excerpt.toLowerCase().includes(k))
      const missing = keywords.filter((k) => !attachment.excerpt.toLowerCase().includes(k)).slice(0, 5)
      return [
        `Scanned "${attachment.name}" (${attachment.sizeKb} KB).`,
        found.length
          ? `Detected technical skills: ${found.join(', ')}.`
          : 'No standard tech keywords detected in the top excerpt—consider adding clear skill tags.',
        `Suggested additions depending on target role: ${missing.join(', ')}.`,
        'Tip: Open Resume Studio from the sidebar for full ATS scoring and PDF export.',
      ].join('\n\n')
    }
    return `Attached "${attachment.name}" (${attachment.sizeKb} KB). For binary PDF/DOCX files in offline dev mode, paste your resume text here or use Resume Studio -> ATS Analyzer for full keyword scoring.`
  }

  // In Recruiter mode, try our Express backend AI Hiring Assistant first
  if (mode === 'recruiter') {
    try {
      const res = await api.askHiringAssistant(text)
      if (res) {
        const lines = []
        if (res.title) lines.push(res.title)
        if (res.summary) lines.push(res.summary)
        if (Array.isArray(res.candidates) && res.candidates.length) {
          lines.push(
            'Top matches:\n' +
              res.candidates
                .slice(0, 5)
                .map((c) => `• ${c.name} (${c.role || 'Candidate'}) — ${c.matchScore ?? c.score ?? ''}% match`)
                .join('\n')
          )
        }
        if (Array.isArray(res.questions) && res.questions.length) {
          lines.push(
            'Suggested questions:\n' + res.questions.slice(0, 5).map((q, idx) => `${idx + 1}. ${q}`).join('\n')
          )
        }
        if (res.jd) {
          lines.push(
            `Role: ${res.jd.role}\nSummary: ${res.jd.overview || ''}\nSkills: ${(res.jd.skills || []).join(', ')}`
          )
        }
        if (lines.length > 0) return lines.join('\n\n')
      }
    } catch {
      // Fall through to portal-aware recruiter summary
    }

    const activeJobs = jobs.filter((j) => j.status !== 'Closed' && j.status !== 'Expired')
    return `Recruiter Mode Active:\n• Open Jobs: ${activeJobs.length}\n• Candidates in Talent Pool: ${candidates.length}\n• Total Applications: ${apps.length}\n\nAsk me to draft a job description, suggest interview questions, or review candidate pipeline status.`
  }

  // Job Seeker smart local responses using live portal state
  if (lower.includes('job') || lower.includes('find') || lower.includes('intern') || lower.includes('opening') || lower.includes('vacancy')) {
    const tokens = lower
      .replace(/[^a-z0-9+.#\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 2 && !['find', 'jobs', 'for', 'with', 'show', 'some', 'the', 'and'].includes(t))

    let matches = jobs
    if (tokens.length > 0) {
      const filtered = jobs.filter((j) => {
        const hay = `${j.title || ''} ${j.company || ''} ${j.location || ''} ${(j.skills || []).join(' ')} ${j.type || ''}`.toLowerCase()
        return tokens.some((tok) => hay.includes(tok))
      })
      if (filtered.length > 0) matches = filtered
    }

    const top = matches.slice(0, 4)
    if (top.length === 0) {
      return 'There are currently no matching jobs loaded. Try browsing "Find Jobs" from the sidebar to refresh filters.'
    }
    return (
      `Here are ${top.length} live opportunities on 7CodeArena:\n` +
      top
        .map(
          (j) =>
            `• ${j.title} at ${j.company} (${j.location || j.mode || 'Remote'}) — ${j.salary || j.stipend || 'Competitive'}`
        )
        .join('\n') +
      `\n\nYou have ${saved.length} saved jobs and ${apps.length} active applications.`
    )
  }

  if (lower.includes('ats') || lower.includes('score')) {
    return 'ATS (Applicant Tracking System) Score measures how closely your resume matches a job description across required skills, role keywords, quantified impact, and clean formatting.\n\nTo boost your score:\n1. Mirror exact technical keywords from the job post.\n2. Quantify achievements (e.g., "Reduced API latency by 35%").\n3. Avoid multi-column tables or image-only PDFs.\n4. Run a scan inside Resume Studio -> ATS Analyzer.'
  }

  if (lower.includes('resume') || lower.includes('cv')) {
    const userSkills = Array.isArray(profile?.skills) ? profile.skills.join(', ') : ''
    return (
      `Ways to sharpen your resume right now:\n1. Lead with a 2-line summary tailored to your target role.\n2. Put your strongest projects & measurable outcomes in bullet points (Action + Tool + Metric).\n3. Keep skills scannable and matched to job keywords.` +
      (userSkills ? `\n\nSkills currently on your profile: ${userSkills}.` : '') +
      '\n\nYou can also upload a `.txt` or `.md` resume in the File Upload box for a quick keyword scan.'
    )
  }

  if (lower.includes('interview') || lower.includes('prep') || lower.includes('tips')) {
    return 'Quick Interview Prep Checklist:\n1. Use the STAR method (Situation, Task, Action, Result) for behavioral questions.\n2. Be ready to explain 2 projects end-to-end: architecture, tradeoffs, and edge cases.\n3. Practice core DSA & system/API debugging out loud.\n4. Prepare 2 smart questions for the interviewer about team workflow and roadmap.'
  }

  return `I'm connected to your 7CodeArena portal (${jobs.length} jobs live, ${apps.length} applications tracked). Try asking:\n• "Find React or Python jobs for me"\n• "Improve my resume"\n• "How does ATS score work?"\n• "Interview tips"`
}
