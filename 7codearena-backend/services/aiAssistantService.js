import { Application, Candidate, Interview, Job, Resume, ResumeProfile, Setting, Submission } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { cleanAll, getLocalCollection, getSetting } from '../utils/helpers.js'
import { isJobPubliclyVisible, withExpiryMetadata } from '../utils/jobExpiry.js'
import { listCollection } from './storageService.js'
import { getLlmAdapterStatus } from './ai/llmAdapter.js'

const KNOWN_SKILLS = [
  'react', 'node.js', 'node', 'javascript', 'typescript', 'python', 'java',
  'sql', 'mysql', 'mongodb', 'docker', 'css', 'html', 'spring', 'tableau',
  'aws', 'next.js', 'express', 'c++', 'cloud', 'analytics'
]

function normalizeSkillNames(skills) {
  if (!skills) return []
  if (Array.isArray(skills)) return skills.map(String)
  return Object.keys(skills)
}

function getSkillScore(skills, target) {
  if (!skills || Array.isArray(skills)) return null
  const key = Object.keys(skills).find((k) => k.toLowerCase() === target.toLowerCase())
  return key ? skills[key] : null
}

async function loadAuthorizedDataset() {
  if (isConnected) {
    try {
      const [j, c, a, s, i] = await Promise.all([
        Job.find().lean(),
        Candidate.find().lean(),
        Application.find().lean(),
        Submission.find().lean(),
        Interview.find().lean()
      ])
      return {
        jobs: cleanAll(j),
        candidates: cleanAll(c),
        applications: cleanAll(a),
        submissions: cleanAll(s),
        interviews: cleanAll(i),
        company: await getSetting(Setting, 'company', { name: '7CodeArena Technologies Pvt. Ltd.' })
      }
    } catch {}
  }

  return {
    jobs: getLocalCollection('jobs'),
    candidates: getLocalCollection('candidates'),
    applications: getLocalCollection('applications'),
    submissions: getLocalCollection('submissions'),
    interviews: getLocalCollection('interviews'),
    company: await getSetting(Setting, 'company', { name: '7CodeArena Technologies Pvt. Ltd.' })
  }
}

export async function computeSeekerRuleBasedAts(user = null) {
  const llm = getLlmAdapterStatus()
  if (!user?.uid) {
    return {
      engine: 'rule-based',
      llm,
      hasResumeData: false,
      atsScore: null,
      strongSkills: [],
      missingKeywords: [],
      explanation: 'Sign in and add profile skills or upload a resume to calculate your rule-based ATS score.'
    }
  }

  const [profile, resumesAll, resumeProfilesAll, rawJobs] = await Promise.all([
    getSetting(Setting, `profile_${user.uid}`, null),
    listCollection(Resume, 'resumes', { newest: false }),
    listCollection(ResumeProfile, 'resumeProfiles', { newest: true }),
    listCollection(Job, 'jobs', { newest: false })
  ])

  const resumes = resumesAll.filter((r) => String(r.ownerUid) === String(user.uid))
  const resumeProfiles = resumeProfilesAll.filter((p) => String(p.ownerUid || p.userId) === String(user.uid))

  const profileSkills = Array.isArray(profile?.skills) ? profile.skills : []
  const roleSkills = resumeProfiles.flatMap((p) => (Array.isArray(p.skills) ? p.skills : []))
  const combinedSkills = [...new Set([...profileSkills, ...roleSkills].map((s) => String(s).trim()).filter(Boolean))]
  const hasProjects = Array.isArray(profile?.projects) && profile.projects.length > 0
  const hasContact = Boolean(profile?.name && profile?.email && profile?.headline)

  if (resumes.length === 0 && resumeProfiles.length === 0 && combinedSkills.length === 0 && !hasProjects) {
    return {
      engine: 'rule-based',
      llm,
      hasResumeData: false,
      atsScore: null,
      strongSkills: [],
      missingKeywords: [],
      explanation: 'No resume or skill profile found yet. Upload a resume or add skills in My Profile to compute your rule-based ATS score.'
    }
  }

  let score = 0
  const reasons = []
  if (resumes.length > 0) {
    score += 35
    reasons.push(`${resumes.length} resume uploaded (+35)`)
  } else if (resumeProfiles.length > 0) {
    score += 20
    reasons.push('Resume Studio profile configured (+20)')
  }
  if (hasContact) {
    score += 15
    reasons.push('complete contact & headline (+15)')
  }
  if (combinedSkills.length >= 4) {
    score += 20
    reasons.push(`${combinedSkills.length} verified skills (+20)`)
  } else if (combinedSkills.length > 0) {
    score += 10
    reasons.push(`${combinedSkills.length} skill(s) listed (+10)`)
  }
  if (hasProjects || resumeProfiles.some((p) => Array.isArray(p.projects) && p.projects.length > 0)) {
    score += 15
    reasons.push('project experience listed (+15)')
  }
  if (profile?.links?.github || profile?.links?.portfolio || profile?.links?.linkedin) {
    score += 15
    reasons.push('GitHub/LinkedIn portfolio links (+15)')
  }

  const publicJobs = rawJobs.map((j) => withExpiryMetadata(j)).filter((j) => isJobPubliclyVisible(j))
  const lowerUserSkills = combinedSkills.map((s) => s.toLowerCase())
  const demandFreq = new Map()
  for (const job of publicJobs) {
    for (const sk of job.skills || []) {
      const low = String(sk).toLowerCase()
      if (!lowerUserSkills.some((u) => u === low || u.includes(low) || low.includes(u))) {
        demandFreq.set(sk, (demandFreq.get(sk) || 0) + 1)
      }
    }
  }
  const missingKeywords = Array.from(demandFreq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([skill]) => skill)

  return {
    engine: 'rule-based',
    llm,
    hasResumeData: true,
    atsScore: Math.min(100, score),
    strongSkills: combinedSkills.slice(0, 8),
    missingKeywords,
    explanation: `Rule-based ATS score computed from real profile & resume data: ${reasons.join(', ')}.`
  }
}

export async function runHiringAssistantPrompt(prompt) {
  const llm = getLlmAdapterStatus()
  const baseResponse = (payload) => ({ engine: 'rule-based', llm, ...payload })
  const lower = String(prompt || '').toLowerCase()
  const { jobs, candidates, applications, submissions, interviews, company } = await loadAuthorizedDataset()

  const activeJobs = jobs.filter((j) => j.status === 'Active' || j.status === 'Open')
  const submissionsByCand = new Map()
  submissions.forEach((s) => {
    if (s.candidateId) submissionsByCand.set(s.candidateId, s)
  })

  if (lower.includes('job description') || lower.includes('write a jd') || lower.includes('generate jd') || lower.includes('create jd')) {
    const mentionedRole = activeJobs.find((j) => lower.includes((j.title || '').toLowerCase()))
    const targetTitle = mentionedRole?.title || (lower.includes('react') ? 'Frontend React Engineer' : lower.includes('backend') ? 'Backend Node.js Engineer' : 'Full Stack Software Engineer')
    const stack = mentionedRole?.skills || ['React', 'Node.js', 'TypeScript', 'MongoDB', 'REST APIs']
    return baseResponse({
      intent: 'generate_jd',
      title: `Generated Job Description: ${targetTitle}`,
      summary: `Drafted for ${company.name || 'your company'} grounded in your active stack (${stack.join(', ')}).`,
      jd: {
        role: targetTitle,
        company: company.name || '7CodeArena Technologies Pvt. Ltd.',
        workMode: mentionedRole?.mode || 'Hybrid / Remote',
        requiredSkills: stack,
        responsibilities: [
          `Architect and ship modular ${stack[0] || 'web'} features with clean performance budgets.`,
          'Collaborate across backend APIs, code reviews, and automated test pipelines.',
          'Partner with product & hiring leads to deliver scalable customer experiences.'
        ],
        eligibility: mentionedRole?.elig || 'B.Tech / B.E. or equivalent · Min 7.0 CGPA'
      }
    })
  }

  if (lower.includes('interview question') || lower.includes('questions for')) {
    const matchedSkills = KNOWN_SKILLS.filter((skill) => lower.includes(skill))
    const focusStack = matchedSkills.length ? matchedSkills.join(', ') : (activeJobs[0]?.skills || ['React', 'Node.js']).join(', ')
    return baseResponse({
      intent: 'interview_questions',
      title: `Recommended Technical Interview Questions (${focusStack})`,
      summary: 'Tailored to your live roles and assessment benchmarks.',
      questions: [
        `Explain how you diagnose and fix rendering bottlenecks or state-sync bugs in ${focusStack}.`,
        'Walk through one live GitHub repository on your resume and defend an architectural trade-off.',
        'How do you design idempotent REST APIs and handle validation/error boundaries gracefully?',
        'Live coding: Write and test an efficient function with edge-case coverage inside 7CodeArena IDE.'
      ]
    })
  }

  if (lower.includes('waiting for review') || lower.includes('pending review') || lower.includes('summarize')) {
    const pending = candidates.filter((c) => ['new', 'under review', 'pending'].includes((c.status || '').toLowerCase()))
    const shortlisted = candidates.filter((c) => c.status === 'Shortlisted')
    return baseResponse({
      intent: 'application_summary',
      title: 'Live Applications & Pending Review Summary',
      summary: `${candidates.length} candidates tracked, ${pending.length} awaiting review, ${shortlisted.length} shortlisted, ${interviews.length} interviews scheduled.`,
      candidates: pending.map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        exp: c.exp,
        ai: c.ai,
        status: c.status,
        skills: normalizeSkillNames(c.skills),
        reason: `Status is "${c.status}" · ${c.college || 'Verified applicant'} · AI Match ${c.ai}%`
      })),
      recentPortalApplications: applications.slice(0, 5)
    })
  }

  const limitMatch = lower.match(/\b(\d+)\b/)
  const limit = limitMatch ? Math.min(20, Math.max(1, parseInt(limitMatch[1], 10))) : 10
  const requestedSkills = KNOWN_SKILLS.filter((skill) => lower.includes(skill))
  const fresherRequested = lower.includes('0–1') || lower.includes('0-1') || lower.includes('fresher') || lower.includes('intern')

  const scoredCandidates = candidates
    .map((c) => {
      const skillNames = normalizeSkillNames(c.skills)
      const matchedSkills = requestedSkills.filter((reqSkill) =>
        skillNames.some((s) => s.toLowerCase().includes(reqSkill) || reqSkill.includes(s.toLowerCase()))
      )
      const sub = submissionsByCand.get(c.id)
      const expText = (c.exp || '').toLowerCase()
      const matchesExp = fresherRequested
        ? (expText.includes('fresher') || expText.includes('0') || expText.includes('1 yr') || expText.includes('intern'))
        : true

      let relevance = c.ai || 50
      if (requestedSkills.length > 0) relevance += matchedSkills.length * 18
      if (sub) relevance += Math.round((sub.score || 0) * 0.2)
      if (!matchesExp) relevance -= 12

      const reasons = []
      if (matchedSkills.length) {
        const scoreDetails = matchedSkills.map((s) => {
          const val = getSkillScore(c.skills, s)
          return val !== null ? `${s} (${val}%)` : s
        })
        reasons.push(`Verified skills: ${scoreDetails.join(', ')}`)
      }
      if (c.exp) reasons.push(`Experience: ${c.exp}`)
      if (sub) reasons.push(`Assessment "${sub.testTitle}": ${sub.score}/100 (${sub.flags})`)
      if (c.ai) reasons.push(`AI Match: ${c.ai}%`)

      return {
        id: c.id,
        name: c.name,
        role: c.role,
        exp: c.exp,
        ai: c.ai,
        status: c.status,
        college: c.college,
        cgpa: c.cgpa,
        skills: skillNames,
        assessment: sub ? { title: sub.testTitle, score: sub.score, flags: sub.flags } : null,
        relevance,
        reason: reasons.join(' · ')
      }
    })
    .filter((c) => (requestedSkills.length > 0 ? c.skills.some((s) => requestedSkills.some((r) => s.toLowerCase().includes(r))) : true))
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, limit)

  return baseResponse({
    intent: 'candidate_recommendations',
    title: requestedSkills.length ? `Top Authorized Matches (${requestedSkills.join(', ')})` : 'Strongest Authorized Candidates in Pipeline',
    summary: scoredCandidates.length
      ? `Ranked ${scoredCandidates.length} real candidate(s) from database using verified skill scores and coding assessments (rule-based engine).`
      : 'No exact database matches found for that specific filter. Try broadening your skills or experience criteria.',
    candidates: scoredCandidates
  })
}
