import { z } from 'zod'
import { Job, ResumeProfile, Setting, Submission, Resume } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { wrap, clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection, getSetting } from '../utils/helpers.js'

const resumeProfileSchema = z.object({
  title: z.string().min(1, 'Resume profile title is required').max(120),
  targetRole: z.string().min(1, 'Target role is required').max(120),
  template: z.enum(['classic', 'modern', 'compact']).default('modern'),
  fullName: z.string().optional().default(''),
  email: z.string().optional().default(''),
  phone: z.string().optional().default(''),
  location: z.string().optional().default(''),
  summary: z.string().optional().default(''),
  skills: z.array(z.string()).optional().default([]),
  education: z.object({
    college: z.string().optional().default(''),
    degree: z.string().optional().default(''),
    branch: z.string().optional().default(''),
    gradYear: z.union([z.string(), z.number()]).optional().default(''),
    cgpa: z.union([z.string(), z.number()]).optional().default('')
  }).optional(),
  experience: z.array(z.object({
    company: z.string().optional().default(''),
    title: z.string().optional().default(''),
    type: z.string().optional().default(''),
    startDate: z.string().optional().default(''),
    endDate: z.string().optional().default(''),
    responsibilities: z.string().optional().default('')
  })).optional().default([]),
  projects: z.array(z.object({
    name: z.string().optional().default(''),
    tech: z.string().optional().default(''),
    github: z.string().optional().default(''),
    demo: z.string().optional().default(''),
    description: z.string().optional().default('')
  })).optional().default([]),
  links: z.object({
    github: z.string().optional().default(''),
    linkedin: z.string().optional().default(''),
    portfolio: z.string().optional().default(''),
    codingProfile: z.string().optional().default('')
  }).optional(),
  isDefault: z.boolean().optional().default(false)
})

async function buildStarterResumeFromProfile() {
  const prof = await getSetting(Setting, 'profile', {})
  return {
    id: 1,
    userId: 'default',
    title: `${prof.headline || 'Software Engineer'} – Master Resume`,
    targetRole: prof.headline || 'Frontend Engineer',
    template: 'modern',
    fullName: prof.name || 'Aarav Mehta',
    email: prof.email || 'aarav@example.com',
    phone: prof.mobile || '+91 98765 43210',
    location: prof.city || 'Kolkata, India',
    summary: prof.about || 'Engineer focused on building accessible, high-performance web applications with React, JavaScript, and Node.js.',
    skills: Array.isArray(prof.skills) ? prof.skills : ['React', 'JavaScript', 'SQL', 'CSS', 'Node.js'],
    education: prof.education || {
      college: 'IIT Kharagpur',
      degree: 'B.Tech',
      branch: 'Computer Science',
      gradYear: '2026',
      cgpa: '8.4'
    },
    experience: Array.isArray(prof.experience) ? prof.experience : [],
    projects: Array.isArray(prof.projects) ? prof.projects : [],
    links: prof.links || {},
    isDefault: true,
    updatedAt: new Date().toISOString()
  }
}

async function loadResumeProfiles(uid) {
  let list = []
  if (isConnected) {
    try {
      const q = uid ? { $or: [{ userId: uid }, { userId: 'default' }] } : {}
      list = cleanAll(await ResumeProfile.find(q).sort(NEWEST_FIRST).lean())
    } catch {
      list = getLocalCollection('resumeProfiles')
    }
  } else {
    list = getLocalCollection('resumeProfiles')
  }

  if (!list.length) {
    const starter = await buildStarterResumeFromProfile()
    saveLocalCollection('resumeProfiles', [starter])
    if (isConnected) {
      try { await ResumeProfile.create(starter) } catch {}
    }
    return [starter]
  }
  return list
}

// GET /api/resume-profiles
export const getResumeProfiles = wrap(async (req, res) => {
  const list = await loadResumeProfiles(req.user?.uid)
  res.json(list)
})

// POST /api/resume-profiles
export const createResumeProfile = wrap(async (req, res) => {
  const parsed = resumeProfileSchema.safeParse(req.body || {})
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid resume profile', details: parsed.error.flatten().fieldErrors })
  }

  const list = await loadResumeProfiles(req.user?.uid)
  const maxId = list.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)
  const payload = {
    id: maxId + 1,
    userId: req.user?.uid || 'default',
    ...parsed.data,
    updatedAt: new Date().toISOString()
  }

  if (payload.isDefault) {
    if (isConnected) {
      try { await ResumeProfile.updateMany({}, { $set: { isDefault: false } }) } catch {}
    }
    list.forEach(item => { item.isDefault = false })
  }

  if (isConnected) {
    try {
      const created = await ResumeProfile.create(payload)
      saveLocalCollection('resumeProfiles', [payload, ...list])
      return res.status(201).json(clean(created))
    } catch {}
  }

  saveLocalCollection('resumeProfiles', [payload, ...list])
  res.status(201).json(payload)
})

// PUT /api/resume-profiles/:id
export const updateResumeProfile = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  const parsed = resumeProfileSchema.partial().safeParse(req.body || {})
  if (!parsed.success) {
    return res.status(400).json({ error: 'Invalid resume updates', details: parsed.error.flatten().fieldErrors })
  }

  const updates = { ...parsed.data, updatedAt: new Date().toISOString() }
  const list = await loadResumeProfiles(req.user?.uid)

  if (updates.isDefault) {
    if (isConnected) {
      try { await ResumeProfile.updateMany({}, { $set: { isDefault: false } }) } catch {}
    }
    list.forEach(item => { item.isDefault = false })
  }

  const idx = list.findIndex(r => r.id === id)
  if (idx === -1) return res.status(404).json({ error: 'Resume profile not found' })

  const updated = { ...list[idx], ...updates }
  list[idx] = updated
  saveLocalCollection('resumeProfiles', list)

  if (isConnected) {
    try {
      const dbDoc = await ResumeProfile.findOneAndUpdate({ id }, { $set: updates }, { new: true, strict: false }).lean()
      if (dbDoc) return res.json(clean(dbDoc))
    } catch {}
  }

  res.json(updated)
})

// DELETE /api/resume-profiles/:id
export const deleteResumeProfile = wrap(async (req, res) => {
  const id = parseInt(req.params.id, 10)
  if (isConnected) {
    try { await ResumeProfile.findOneAndDelete({ id }) } catch {}
  }
  const list = getLocalCollection('resumeProfiles')
  saveLocalCollection('resumeProfiles', list.filter(r => r.id !== id))
  res.json({ deleted: true, id })
})

// POST /api/resume-profiles/ai-generate
export const aiGenerateResumeContent = wrap(async (req, res) => {
  const body = req.body || {}
  const targetRole = String(body.targetRole || 'Software Engineer').trim()
  const skills = Array.isArray(body.skills) ? body.skills : []
  const projects = Array.isArray(body.projects) ? body.projects : []
  const experience = Array.isArray(body.experience) ? body.experience : []
  const education = body.education || {}

  // Optional external Gemini API support via environment variable (never hardcoded)
  const geminiKey = process.env.GEMINI_API_KEY
  if (geminiKey) {
    try {
      const promptText = `You are a technical resume coach. Output strict JSON with keys "summary" (string, 2-3 crisp sentences) and "bullets" (array of 3 strong quantified bullet strings) for a ${targetRole} candidate with skills: ${skills.join(', ')}, education: ${education.degree || ''} at ${education.college || ''}, projects: ${projects.map(p => p.name).join(', ')}. Do not invent fake employers.`
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] })
      })
      if (resp.ok) {
        const json = await resp.json()
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || ''
        const match = raw.match(/\{[\s\S]*\}/)
        if (match) {
          const parsed = JSON.parse(match[0])
          if (parsed.summary && Array.isArray(parsed.bullets)) {
            return res.json({ source: 'gemini', ...parsed })
          }
        }
      }
    } catch (err) {
      console.warn('Gemini resume fallback triggered:', err.message)
    }
  }

  // Grounded deterministic synthesizer using candidate's actual data
  const topSkills = skills.slice(0, 5).join(', ') || 'modern software engineering'
  const eduNote = education.degree && education.college
    ? `${education.degree}${education.branch ? ` in ${education.branch}` : ''} candidate from ${education.college}`
    : `${targetRole} candidate`
  const projectHighlight = projects[0]?.name
    ? ` Delivered production-grade projects including ${projects[0].name}${projects[0].tech ? ` (${projects[0].tech})` : ''}.`
    : ''

  const summary = `${eduNote} specializing in ${topSkills} for ${targetRole} roles.${projectHighlight} Committed to clean architecture, testable code, and measurable product impact.`

  const bullets = [
    experience[0]?.company
      ? `Engineered and shipped core features as ${experience[0].title || 'Intern'} at ${experience[0].company}, improving UI responsiveness and code maintainability.`
      : `Architected modular components using ${skills.slice(0, 3).join(', ') || 'React & JavaScript'}, emphasizing accessibility and clean state management.`,
    projects[0]?.name
      ? `Built ${projects[0].name} using ${projects[0].tech || topSkills}, implementing end-to-end API integration and persistent storage.`
      : `Designed RESTful APIs and database queries with structured validation and error handling.`,
    `Practiced collaborative Git workflows, automated testing, and performance optimization across modern developer toolchains.`
  ]

  res.json({ source: 'grounded_synthesizer', summary, bullets })
})

// POST /api/ats/analyze
export const analyzeAtsResume = wrap(async (req, res) => {
  const { resumeProfileId, resumeText = '', jobId, targetJobDescription = '' } = req.body || {}

  let targetJob = null
  if (jobId) {
    if (isConnected) {
      try { targetJob = await Job.findOne({ id: Number(jobId) }).lean() } catch {}
    }
    if (!targetJob) {
      targetJob = getLocalCollection('jobs').find(j => j.id === Number(jobId))
    }
  }

  let profileData = null
  if (resumeProfileId) {
    const profiles = await loadResumeProfiles(req.user?.uid)
    profileData = profiles.find(p => p.id === Number(resumeProfileId)) || profiles[0]
  } else if (!resumeText.trim()) {
    const profiles = await loadResumeProfiles(req.user?.uid)
    profileData = profiles[0]
  }

  const combinedResumeText = [
    resumeText,
    profileData?.fullName,
    profileData?.email,
    profileData?.phone,
    profileData?.targetRole,
    profileData?.summary,
    (profileData?.skills || []).join(' '),
    (profileData?.experience || []).map(e => `${e.title} ${e.company} ${e.responsibilities}`).join(' '),
    (profileData?.projects || []).map(p => `${p.name} ${p.tech} ${p.description} ${p.github} ${p.demo}`).join(' '),
    profileData?.education ? `${profileData.education.degree} ${profileData.education.college} ${profileData.education.branch}` : '',
    profileData?.links ? `${profileData.links.github || ''} ${profileData.links.linkedin || ''} ${profileData.links.portfolio || ''}` : ''
  ].filter(Boolean).join(' ').toLowerCase()

  const TECH_VOCAB = [
    'react', 'javascript', 'typescript', 'node.js', 'express', 'mongodb', 'sql', 'mysql',
    'python', 'java', 'c++', 'html', 'css', 'docker', 'aws', 'git', 'github', 'rest',
    'api', 'next.js', 'figma', 'data analytics', 'machine learning', 'testing', 'agile'
  ]

  const jdText = [
    targetJob?.title,
    targetJob?.desc,
    (targetJob?.skills || []).join(' '),
    targetJobDescription
  ].filter(Boolean).join(' ').toLowerCase()

  // Keywords extracted from target job or JD text
  const requiredKeywordsSet = new Set()
  if (Array.isArray(targetJob?.skills)) {
    targetJob.skills.forEach(s => requiredKeywordsSet.add(s.trim()))
  }
  TECH_VOCAB.forEach(term => {
    if (jdText.includes(term)) requiredKeywordsSet.add(term.toUpperCase() === 'SQL' || term.toUpperCase() === 'AWS' || term.toUpperCase() === 'CSS' || term.toUpperCase() === 'HTML' ? term.toUpperCase() : term.replace(/\b\w/g, c => c.toUpperCase()))
  })

  if (requiredKeywordsSet.size === 0) {
    ['React', 'JavaScript', 'Node.js', 'SQL', 'Git', 'REST APIs'].forEach(k => requiredKeywordsSet.add(k))
  }

  const requiredKeywords = Array.from(requiredKeywordsSet)
  const matchedKeywords = []
  const missingKeywords = []

  requiredKeywords.forEach(kw => {
    const low = kw.toLowerCase()
    const base = low.replace('.js', '')
    if (combinedResumeText.includes(low) || (base.length >= 3 && combinedResumeText.includes(base))) {
      matchedKeywords.push(kw)
    } else {
      missingKeywords.push(kw)
    }
  })

  const keywordRatio = requiredKeywords.length ? matchedKeywords.length / requiredKeywords.length : 0.7
  const hasContact = Boolean((profileData?.email && profileData?.phone) || /\S+@\S+\.\S+/.test(combinedResumeText))
  const hasSummary = Boolean((profileData?.summary && profileData.summary.length > 35) || combinedResumeText.length > 250)
  const hasExperienceOrProjects = Boolean((profileData?.experience?.length || 0) + (profileData?.projects?.length || 0) > 0 || combinedResumeText.includes('project') || combinedResumeText.includes('intern'))
  const hasLinks = Boolean(profileData?.links?.github || profileData?.links?.linkedin || combinedResumeText.includes('github.com') || combinedResumeText.includes('linkedin.com'))
  const hasEducation = Boolean(profileData?.education?.college || combinedResumeText.includes('b.tech') || combinedResumeText.includes('b.sc') || combinedResumeText.includes('degree'))

  const sectionScores = [
    { section: 'Keyword Alignment', score: Math.round(keywordRatio * 100), status: keywordRatio >= 0.7 ? 'Strong' : 'Needs Work' },
    { section: 'Contact & Identity', score: hasContact ? 100 : 40, status: hasContact ? 'Complete' : 'Missing Email/Phone' },
    { section: 'Projects & Experience', score: hasExperienceOrProjects ? 95 : 35, status: hasExperienceOrProjects ? 'Strong' : 'Add Projects' },
    { section: 'Developer Links (GitHub/LinkedIn)', score: hasLinks ? 100 : 25, status: hasLinks ? 'Verified' : 'Add Links' },
    { section: 'Education & Summary', score: (hasEducation && hasSummary) ? 100 : (hasEducation || hasSummary ? 65 : 30), status: (hasEducation && hasSummary) ? 'Complete' : 'Expand' }
  ]

  const atsScore = Math.min(99, Math.round(
    keywordRatio * 48 +
    (hasContact ? 12 : 4) +
    (hasSummary ? 10 : 3) +
    (hasExperienceOrProjects ? 15 : 4) +
    (hasLinks ? 10 : 2) +
    (hasEducation ? 5 : 2)
  ))

  const suggestions = []
  if (missingKeywords.length) {
    suggestions.push(`Add missing target keywords where you have real experience: ${missingKeywords.slice(0, 6).join(', ')}.`)
  }
  if (!hasLinks) {
    suggestions.push('Include clickable GitHub and LinkedIn URLs — technical recruiters filter heavily for code proof.')
  }
  if (!hasExperienceOrProjects) {
    suggestions.push('Include at least 2 technical projects with tech stack tags and live demo/repo links.')
  }
  if (!hasSummary) {
    suggestions.push('Write a concise 2–3 sentence summary aligned directly to the target job title.')
  }
  if (suggestions.length === 0) {
    suggestions.push('Your resume is well-structured for ATS parsing. Tailor project bullet metrics specifically to the job description.')
  }

  res.json({
    atsScore,
    targetTitle: targetJob?.title || profileData?.targetRole || 'Target Role',
    matchedKeywords,
    missingKeywords,
    sectionScores,
    suggestions
  })
})

// GET /api/public-profile/:slug
export const getPublicProfile = wrap(async (req, res) => {
  const requestedSlug = String(req.params.slug || '').trim().toLowerCase()
  const profile = await getSetting(Setting, 'profile', {})
  const currentSlug = (profile.publicSlug || String(profile.name || 'aarav-mehta').toLowerCase().replace(/[^a-z0-9]+/g, '-')).replace(/^-+|-+$/g, '')

  if (requestedSlug && requestedSlug !== currentSlug && requestedSlug !== 'aarav-mehta' && requestedSlug !== 'me') {
    return res.status(404).json({ error: 'Public developer portfolio not found' })
  }

  if (profile.links?.visibility === 'Private') {
    return res.json({
      private: true,
      name: profile.name || '7CodeArena Member',
      message: 'This developer has set their public profile visibility to Private.'
    })
  }

  let submissions = []
  let resumes = []
  if (isConnected) {
    try {
      submissions = cleanAll(await Submission.find({ candidateId: 1 }).lean())
      resumes = cleanAll(await Resume.find().lean())
    } catch {
      submissions = getLocalCollection('submissions').filter(s => s.candidateId === 1)
      resumes = getLocalCollection('resumes')
    }
  } else {
    submissions = getLocalCollection('submissions').filter(s => s.candidateId === 1)
    resumes = getLocalCollection('resumes')
  }

  res.json({
    private: false,
    publicSlug: currentSlug,
    name: profile.name || 'Aarav Mehta',
    headline: profile.headline || 'Frontend Developer',
    city: profile.city || 'Kolkata, India',
    about: profile.about || '',
    education: profile.education || {},
    skills: profile.skills || [],
    experience: profile.experience || [],
    projects: profile.projects || [],
    links: profile.links || {},
    verifiedAssessments: submissions,
    resumesCount: resumes.length
  })
})
