import { Job, Candidate, Application, Submission, Interview, Setting } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, cleanAll, getLocalCollection, getSetting } from '../utils/helpers.js'

async function loadAuthorizedData() {
  let jobs = []
  let candidates = []
  let applications = []
  let submissions = []
  let interviews = []

  if (isConnected) {
    try {
      const [j, c, a, s, i] = await Promise.all([
        Job.find().lean(),
        Candidate.find().lean(),
        Application.find().lean(),
        Submission.find().lean(),
        Interview.find().lean()
      ])
      jobs = cleanAll(j)
      candidates = cleanAll(c)
      applications = cleanAll(a)
      submissions = cleanAll(s)
      interviews = cleanAll(i)
    } catch {
      jobs = getLocalCollection('jobs')
      candidates = getLocalCollection('candidates')
      applications = getLocalCollection('applications')
      submissions = getLocalCollection('submissions')
      interviews = getLocalCollection('interviews')
    }
  } else {
    jobs = getLocalCollection('jobs')
    candidates = getLocalCollection('candidates')
    applications = getLocalCollection('applications')
    submissions = getLocalCollection('submissions')
    interviews = getLocalCollection('interviews')
  }

  const company = await getSetting(Setting, 'company', { name: '7CodeArena Technologies Pvt. Ltd.' })
  return { jobs, candidates, applications, submissions, interviews, company }
}

function normalizeSkillNames(skills) {
  if (!skills) return []
  if (Array.isArray(skills)) return skills.map(s => String(s))
  return Object.keys(skills)
}

function getSkillScore(skills, target) {
  if (!skills || Array.isArray(skills)) return null
  const key = Object.keys(skills).find(k => k.toLowerCase() === target.toLowerCase())
  return key ? skills[key] : null
}

const KNOWN_SKILLS = [
  'react', 'node.js', 'node', 'javascript', 'typescript', 'python', 'java',
  'sql', 'mysql', 'mongodb', 'docker', 'css', 'html', 'spring', 'tableau',
  'aws', 'next.js', 'express', 'c++', 'cloud', 'analytics'
]

// POST /api/ai/hiring-assistant
export const askHiringAssistant = wrap(async (req, res) => {
  const prompt = String((req.body || {}).prompt || '').trim()
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' })
  }

  const lower = prompt.toLowerCase()
  const { jobs, candidates, applications, submissions, interviews, company } = await loadAuthorizedData()

  const activeJobs = jobs.filter(j => j.status === 'Active' || j.status === 'Open')
  const submissionsByCand = new Map()
  submissions.forEach(s => {
    if (s.candidateId) submissionsByCand.set(s.candidateId, s)
  })

  // 1. Intent: Generate Job Description
  if (lower.includes('job description') || lower.includes('write a jd') || lower.includes('generate jd') || lower.includes('create jd')) {
    const mentionedRole = activeJobs.find(j => lower.includes((j.title || '').toLowerCase()))
    const targetTitle = mentionedRole?.title || (lower.includes('react') ? 'Frontend React Engineer' : lower.includes('backend') ? 'Backend Node.js Engineer' : 'Full Stack Software Engineer')
    const stack = mentionedRole?.skills || ['React', 'Node.js', 'TypeScript', 'MongoDB', 'REST APIs']

    return res.json({
      intent: 'generate_jd',
      title: `Generated Job Description: ${targetTitle}`,
      summary: `Drafted for ${company.name || 'your company'} grounded in your active stack (${stack.join(', ')}).`,
      jd: {
        role: targetTitle,
        company: company.name || '7CodeArena Partner',
        mode: mentionedRole?.mode || 'Hybrid',
        experience: mentionedRole?.exp || '0–2 years',
        overview: `Join ${company.name || 'our engineering team'} to architect, ship, and scale high-impact features for modern developer and hiring workflows.`,
        responsibilities: [
          `Build and maintain clean, accessible production features using ${stack.slice(0, 3).join(', ')}.`,
          'Collaborate across product, design, and backend teams through crisp code reviews and system design.',
          'Write automated tests, monitor telemetry, and optimize query and rendering latency.'
        ],
        requirements: [
          `Proficiency in ${stack.join(', ')}.`,
          'Strong CS fundamentals, problem-solving ability, and clean Git workflow.',
          'Verified 7CodeArena coding assessment readiness.'
        ]
      },
      recommendations: [],
      meta: { source: 'authorized_database', jobsAnalyzed: activeJobs.length }
    })
  }

  // 2. Intent: Suggest Interview Questions
  if (lower.includes('interview question') || lower.includes('questions for') || lower.includes('suggest questions')) {
    const matchedSkills = KNOWN_SKILLS.filter(sk => lower.includes(sk))
    const focusSkills = matchedSkills.length ? matchedSkills : ['React', 'Node.js', 'SQL', 'System Design']

    const questionBank = {
      react: 'Explain how React reconciles list updates, why stable keys prevent subtle state bugs, and how you avoid unnecessary re-renders in large tables.',
      'node.js': 'How does the Node.js event loop handle microtasks vs I/O callbacks, and how would you prevent a heavy CPU task from blocking API requests?',
      node: 'Walk through designing a rate-limited Express API endpoint with graceful database fallbacks.',
      sql: 'Given an applications table and a jobs table, write a query to compute per-job conversion rates and explain which indexes speed it up.',
      python: 'How do generators and async coroutines improve memory usage and throughput in data processing pipelines?',
      javascript: 'Explain closures, event delegation, and how Promise.allSettled differs from Promise.all for dashboard API aggregation.',
      docker: 'How do multi-stage Docker builds shrink image size and improve security for Node.js production services?'
    }

    const questions = focusSkills.slice(0, 5).map(sk => ({
      topic: sk.toUpperCase(),
      question: questionBank[sk.toLowerCase()] || `Walk through a production bug you solved involving ${sk} and how you validated the fix.`,
      evaluates: 'Architecture, debugging depth & real-world trade-offs'
    }))

    return res.json({
      intent: 'interview_questions',
      title: `Tailored Interview Question Set (${focusSkills.join(', ')})`,
      summary: `Prepared ${questions.length} structured technical prompts aligned with ${activeJobs.length} active roles in your workspace.`,
      questions,
      recommendations: [],
      meta: { source: 'authorized_database', activeRoles: activeJobs.slice(0, 3).map(j => j.title) }
    })
  }

  // 3. Intent: Summarize today's applications
  if (lower.includes('summarize') || lower.includes('today')) {
    const todayApps = applications.filter(a => (a.applied || '').toLowerCase() === 'today')
    const byStatus = candidates.reduce((acc, c) => {
      acc[c.status] = (acc[c.status] || 0) + 1
      return acc
    }, {})

    return res.json({
      intent: 'summarize_today',
      title: "Today's Hiring & Application Briefing",
      summary: `You have ${todayApps.length} application(s) logged Today across ${applications.length} tracked applications and ${candidates.length} active candidate records.`,
      bullets: [
        `Pipeline split: ${Object.entries(byStatus).map(([k, v]) => `${v} ${k}`).join(' · ') || 'No candidates yet'}`,
        `Today's interviews scheduled: ${interviews.filter(i => (i.date || '').toLowerCase() === 'today').length} (Total interviews: ${interviews.length})`,
        `Verified assessment submissions: ${submissions.length} (${submissions.filter(s => s.flags === 'Clean').length} clean, ${submissions.filter(s => s.flags !== 'Clean').length} flagged)`
      ],
      recommendations: candidates.slice(0, 3).map(c => ({
        id: c.id,
        name: c.name,
        role: c.role,
        status: c.status,
        ai: c.ai,
        college: c.college,
        skills: normalizeSkillNames(c.skills),
        reason: `Status: ${c.status}${c.ai ? ` · AI Match ${c.ai}%` : ''}${submissionsByCand.get(c.id) ? ` · Assessment ${submissionsByCand.get(c.id).score}/100` : ''}`
      })),
      meta: { source: 'authorized_database', candidatesScanned: candidates.length }
    })
  }

  // 4. Intent: Pending / waiting for review
  if (lower.includes('waiting') || lower.includes('pending') || lower.includes('review')) {
    const waitingCandidates = candidates.filter(c =>
      ['new', 'pending', 'under review'].includes((c.status || '').toLowerCase())
    )
    const waitingApps = applications.filter(a =>
      ['applied', 'under review'].includes((a.status || '').toLowerCase())
    )

    return res.json({
      intent: 'pending_reviews',
      title: 'Applications Waiting for Recruiter Review',
      summary: `Found ${waitingCandidates.length} candidate(s) and ${waitingApps.length} application record(s) awaiting action.`,
      recommendations: waitingCandidates
        .sort((a, b) => (b.ai || 0) - (a.ai || 0))
        .map(c => ({
          id: c.id,
          name: c.name,
          role: c.role,
          status: c.status,
          ai: c.ai,
          college: c.college,
          skills: normalizeSkillNames(c.skills),
          reason: `Currently "${c.status}" · CGPA ${c.cgpa || 'N/A'}${c.ai ? ` · AI Match ${c.ai}%` : ''}`
        })),
      meta: { source: 'authorized_database', pendingCount: waitingCandidates.length }
    })
  }

  // 5. Intent: Find candidates by skills / experience OR identify strongest candidates
  const requestedSkills = KNOWN_SKILLS.filter(sk => lower.includes(sk))
  const isFresherQuery = lower.includes('0–1') || lower.includes('0-1') || lower.includes('fresher') || lower.includes('intern')
  const limitMatch = lower.match(/\b(\d+)\b/)
  const requestedLimit = limitMatch ? Math.min(25, Math.max(1, parseInt(limitMatch[1], 10))) : 10

  let scored = candidates.map(c => {
    const skillList = normalizeSkillNames(c.skills)
    const lowerSkills = skillList.map(s => s.toLowerCase())
    const matchedSkills = requestedSkills.filter(reqSk =>
      lowerSkills.some(cs => cs.includes(reqSk) || reqSk.includes(cs))
    )
    const sub = submissionsByCand.get(c.id)
    const expMatch = isFresherQuery
      ? (!c.exp || String(c.exp).toLowerCase().includes('fresher') || String(c.exp).includes('0') || (c.role || '').toLowerCase().includes('intern') || Boolean(c.college))
      : true

    const skillPoints = matchedSkills.length * 30 + matchedSkills.reduce((acc, sk) => acc + (getSkillScore(c.skills, sk) || 50) * 0.25, 0)
    const compositeScore = (c.ai || 0) + skillPoints + (sub?.score ? sub.score * 0.2 : 0)

    const reasons = []
    if (matchedSkills.length) {
      reasons.push(`Verified skills: ${matchedSkills.map(s => {
        const sc = getSkillScore(c.skills, s)
        return sc ? `${s.toUpperCase()} (${sc}%)` : s.toUpperCase()
      }).join(', ')}`)
    }
    if (c.ai != null) reasons.push(`AI Match ${c.ai}%`)
    if (sub) reasons.push(`Coding Test ${sub.score}/${sub.maxScore || 100} (${sub.flags})`)
    if (c.college) reasons.push(`${c.college} · CGPA ${c.cgpa}`)
    if (isFresherQuery && expMatch) reasons.push('Matches 0–1 yr / campus profile')

    return {
      candidate: c,
      matchedCount: matchedSkills.length,
      expMatch,
      compositeScore,
      reason: reasons.join(' · ') || 'Active candidate profile in database'
    }
  })

  if (requestedSkills.length > 0) {
    scored = scored.filter(item => item.matchedCount > 0 && item.expMatch)
  }

  scored.sort((a, b) => b.compositeScore - a.compositeScore)
  const finalResults = scored.slice(0, requestedLimit).map(item => ({
    id: item.candidate.id,
    name: item.candidate.name,
    role: item.candidate.role,
    status: item.candidate.status,
    ai: item.candidate.ai,
    college: item.candidate.college,
    cgpa: item.candidate.cgpa,
    skills: normalizeSkillNames(item.candidate.skills),
    reason: item.reason
  }))

  const exactNote = requestedSkills.length
    ? `Found ${finalResults.length} real candidate(s) in your authorized database matching ${requestedSkills.join(', ').toUpperCase()}${isFresherQuery ? ' (0–1 yr / fresher tier)' : ''}.${finalResults.length < requestedLimit ? ` (${candidates.length} total candidates currently exist in DB — no synthetic profiles generated.)` : ''}`
    : `Ranked your top ${finalResults.length} candidates across ${activeJobs.length} active job requisitions based on AI match, skill ratings, and verified test scores.`

  return res.json({
    intent: requestedSkills.length ? 'candidate_search' : 'strongest_candidates',
    title: requestedSkills.length ? 'Authorized Candidate Skill Match' : 'Strongest Candidates for Current Jobs',
    summary: exactNote,
    recommendations: finalResults,
    meta: {
      source: 'authorized_database',
      candidatesScanned: candidates.length,
      activeJobsCount: activeJobs.length
    }
  })
})
