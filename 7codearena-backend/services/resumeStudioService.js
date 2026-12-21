import { z } from 'zod'
import { Job, Resume, ResumeProfile, Setting, Submission } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { AppError } from '../utils/errors.js'
import { clean, cleanAll, NEWEST_FIRST, getLocalCollection, saveLocalCollection, getSetting, readDbJson } from '../utils/helpers.js'
import { isPrivilegedAdmin } from '../utils/ownership.js'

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

async function buildStarterResumeFromProfile(uid, user = null) {
  const prof = await getSetting(Setting, `profile_${uid}`, {})
  const allProfiles = getLocalCollection('resumeProfiles')
  const nextId = allProfiles.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1
  return {
    id: nextId,
    userId: uid,
    title: `${prof.headline || 'Software Engineer'} – Master Resume`,
    targetRole: prof.headline || 'Software Engineer',
    template: 'modern',
    fullName: prof.name || user?.name || '',
    email: prof.email || user?.email || '',
    phone: prof.mobile || prof.phone || '',
    location: prof.city || user?.location || '',
    summary: prof.about || '',
    skills: Array.isArray(prof.skills) ? prof.skills : [],
    education: prof.education || {},
    experience: Array.isArray(prof.experience) ? prof.experience : [],
    projects: Array.isArray(prof.projects) ? prof.projects : [],
    links: prof.links || {},
    isDefault: true,
    updatedAt: new Date().toISOString()
  }
}

export async function loadResumeProfiles(uid = null) {
  if (!uid) throw new AppError('Authentication required.', 401)
  let list = []
  if (isConnected) {
    try {
      list = cleanAll(await ResumeProfile.find({ userId: uid }).sort(NEWEST_FIRST).lean())
    } catch {
      list = getLocalCollection('resumeProfiles').filter((p) => String(p.userId) === String(uid))
    }
  } else {
    list = getLocalCollection('resumeProfiles').filter((p) => String(p.userId) === String(uid))
  }

  if (!list.length) {
    const starter = await buildStarterResumeFromProfile(uid)
    const allLocal = getLocalCollection('resumeProfiles')
    saveLocalCollection('resumeProfiles', [starter, ...allLocal])
    if (isConnected) {
      try { await ResumeProfile.create(starter) } catch {}
    }
    return [starter]
  }
  return list
}

export async function createResumeProfileRecord(body = {}, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const parsed = resumeProfileSchema.safeParse(body)
  if (!parsed.success) {
    throw new AppError('Invalid resume profile', 400, parsed.error.flatten().fieldErrors)
  }

  const allProfiles = getLocalCollection('resumeProfiles')
  const userList = await loadResumeProfiles(user.uid)
  const maxId = allProfiles.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)
  const item = {
    id: maxId + 1,
    userId: user.uid,
    ...parsed.data,
    updatedAt: new Date().toISOString()
  }

  if (item.isDefault) {
    if (isConnected) {
      try { await ResumeProfile.updateMany({ userId: user.uid }, { $set: { isDefault: false } }) } catch {}
    }
    allProfiles.forEach((profileItem) => {
      if (String(profileItem.userId) === String(user.uid)) profileItem.isDefault = false
    })
  }

  saveLocalCollection('resumeProfiles', [item, ...allProfiles.filter((r) => String(r.id) !== String(item.id))])
  if (isConnected) {
    try { return clean(await ResumeProfile.create(item)) } catch {}
  }
  return item || userList[0]
}

export async function updateResumeProfileRecord(id, body = {}, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const numericId = parseInt(id, 10)
  const parsed = resumeProfileSchema.partial().safeParse(body)
  if (!parsed.success) {
    throw new AppError('Invalid resume update', 400, parsed.error.flatten().fieldErrors)
  }

  let existingDoc = null
  if (isConnected) {
    try {
      existingDoc = clean(await ResumeProfile.findOne({ id: numericId }).lean())
    } catch {}
  }
  const allLocal = getLocalCollection('resumeProfiles')
  if (!existingDoc) {
    existingDoc = allLocal.find((item) => item.id === numericId) || null
  }
  if (!existingDoc) throw new AppError('Resume profile not found', 404)
  if (String(existingDoc.userId) !== String(user.uid) && !isPrivilegedAdmin(user)) {
    throw new AppError('Access denied: you can only modify your own resume profile.', 403)
  }

  const updates = { ...parsed.data, updatedAt: new Date().toISOString() }

  if (updates.isDefault) {
    if (isConnected) {
      try { await ResumeProfile.updateMany({ userId: existingDoc.userId }, { $set: { isDefault: false } }) } catch {}
    }
    allLocal.forEach((item) => {
      if (String(item.userId) === String(existingDoc.userId)) item.isDefault = false
    })
  }

  const idx = allLocal.findIndex((item) => item.id === numericId)
  const updated = { ...existingDoc, ...updates }
  if (idx !== -1) {
    allLocal[idx] = updated
    saveLocalCollection('resumeProfiles', allLocal)
  }

  if (isConnected) {
    try {
      const dbDoc = await ResumeProfile.findOneAndUpdate({ id: numericId }, { $set: updates }, { new: true, strict: false }).lean()
      if (dbDoc) return clean(dbDoc)
    } catch {}
  }

  return updated
}

export async function deleteResumeProfileRecord(id, user = null) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const numericId = parseInt(id, 10)
  let existingDoc = null
  if (isConnected) {
    try {
      existingDoc = clean(await ResumeProfile.findOne({ id: numericId }).lean())
    } catch {}
  }
  const allLocal = getLocalCollection('resumeProfiles')
  if (!existingDoc) {
    existingDoc = allLocal.find((item) => item.id === numericId) || null
  }
  if (!existingDoc) throw new AppError('Resume profile not found', 404)
  if (String(existingDoc.userId) !== String(user.uid) && !isPrivilegedAdmin(user)) {
    throw new AppError('Access denied: you can only delete your own resume profile.', 403)
  }

  if (isConnected) {
    try { await ResumeProfile.findOneAndDelete({ id: numericId }) } catch {}
  }
  saveLocalCollection('resumeProfiles', allLocal.filter((item) => item.id !== numericId))
  return { deleted: true, id: numericId }
}

export async function synthesizeResumeContent(body = {}) {
  const targetRole = String(body.targetRole || 'Software Engineer').trim()
  const skills = Array.isArray(body.skills) ? body.skills : []
  const projects = Array.isArray(body.projects) ? body.projects : []
  const experience = Array.isArray(body.experience) ? body.experience : []
  const education = body.education || {}

  const geminiKey = process.env.GEMINI_API_KEY
  if (geminiKey) {
    try {
      const promptText = `You are a technical resume coach. Output strict JSON with keys "summary" (string, 2-3 crisp sentences) and "bullets" (array of 3 strong quantified bullet strings) for a ${targetRole} candidate with skills: ${skills.join(', ')}, education: ${education.degree || ''} at ${education.college || ''}, projects: ${projects.map((p) => p.name).join(', ')}. Do not invent fake employers.`
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }] })
        }
      )
      if (resp.ok) {
        const json = await resp.json()
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || ''
        const match = raw.match(/\{[\s\S]*\}/)
        if (match) {
          const parsed = JSON.parse(match[0])
          if (parsed.summary && Array.isArray(parsed.bullets)) {
            return { source: 'gemini', ...parsed }
          }
        }
      }
    } catch (err) {
      console.warn('Gemini resume fallback triggered:', err.message)
    }
  }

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
      : 'Designed RESTful APIs and database queries with structured validation and error handling.',
    'Practiced collaborative Git workflows, automated testing, and performance optimization across modern developer toolchains.'
  ]

  return { source: 'grounded_synthesizer', summary, bullets }
}

export async function analyzeAtsAgainstJob({ resumeProfileId, resumeText = '', jobId, targetJobDescription = '' } = {}, user = null) {
  let targetJob = null
  if (jobId) {
    if (isConnected) {
      try { targetJob = await Job.findOne({ id: Number(jobId) }).lean() } catch {}
    }
    if (!targetJob) {
      targetJob = getLocalCollection('jobs').find((j) => Number(j.id) === Number(jobId))
    }
  }

  let profileData = null
  if (resumeProfileId) {
    const profiles = await loadResumeProfiles(user?.uid)
    profileData = profiles.find((p) => Number(p.id) === Number(resumeProfileId)) || profiles[0]
  } else {
    const profiles = await loadResumeProfiles(user?.uid)
    profileData = profiles[0]
  }

  const combinedResumeText = [
    resumeText,
    profileData?.fullName,
    profileData?.targetRole,
    profileData?.summary,
    ...(profileData?.skills || []),
    ...(profileData?.projects || []).map((p) => `${p.name} ${p.tech} ${p.description}`),
    ...(profileData?.experience || []).map((e) => `${e.title} ${e.company} ${e.responsibilities}`)
  ].join(' ').toLowerCase()

  const commonTechKeywords = [
    'react', 'javascript', 'typescript', 'node.js', 'express', 'mongodb', 'sql',
    'html', 'css', 'git', 'rest api', 'docker', 'testing', 'python', 'java'
  ]
  const jdLower = `${targetJobDescription} ${targetJob?.desc || ''} ${(targetJob?.skills || []).join(' ')}`.toLowerCase()
  const requiredKeywords = targetJob?.skills?.length
    ? [...new Set([...targetJob.skills, ...commonTechKeywords.filter((k) => jdLower.includes(k))])]
    : commonTechKeywords.filter((k) => jdLower.includes(k) || !jdLower.trim()).slice(0, 10)

  const matchedKeywords = []
  const missingKeywords = []
  for (const kw of requiredKeywords) {
    const low = String(kw).toLowerCase()
    const base = low.replace('.js', '')
    if (combinedResumeText.includes(low) || (base.length >= 3 && combinedResumeText.includes(base))) {
      matchedKeywords.push(kw)
    } else {
      missingKeywords.push(kw)
    }
  }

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

  const atsScore = Math.min(
    99,
    Math.round(
      keywordRatio * 48 +
      (hasContact ? 12 : 4) +
      (hasSummary ? 10 : 3) +
      (hasExperienceOrProjects ? 15 : 4) +
      (hasLinks ? 10 : 2) +
      (hasEducation ? 5 : 2)
    )
  )

  const suggestions = []
  if (missingKeywords.length) suggestions.push(`Add missing target keywords where you have real experience: ${missingKeywords.slice(0, 6).join(', ')}.`)
  if (!hasLinks) suggestions.push('Include clickable GitHub and LinkedIn URLs — technical recruiters filter heavily for code proof.')
  if (!hasExperienceOrProjects) suggestions.push('Include at least 2 technical projects with tech stack tags and live demo/repo links.')
  if (!hasSummary) suggestions.push('Write a concise 2–3 sentence summary aligned directly to the target job title.')
  if (suggestions.length === 0) suggestions.push('Your resume is well-structured for ATS parsing. Tailor project bullet metrics specifically to the job description.')

  return {
    atsScore,
    targetTitle: targetJob?.title || profileData?.targetRole || 'Target Role',
    matchedKeywords,
    missingKeywords,
    sectionScores,
    suggestions
  }
}

export async function getPublicDeveloperProfile(slug, requesterUid = null) {
  const requestedSlug = String(slug || '').trim().toLowerCase()
  let matchedProfile = null

  if (requestedSlug === 'me' && requesterUid) {
    matchedProfile = await getSetting(Setting, `profile_${requesterUid}`, null)
  }

  if (!matchedProfile && isConnected) {
    try {
      const profileDocs = await Setting.find({ key: /^profile_/ }).lean()
      const found = profileDocs.find((doc) => {
        const val = doc.value || {}
        const candidateSlug = String(val.publicSlug || val.name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
        return requestedSlug && candidateSlug === requestedSlug
      })
      if (found) matchedProfile = found.value
    } catch {}
  }

  if (!matchedProfile) {
    const db = readDbJson()
    const profileKeys = Object.keys(db).filter((k) => k.startsWith('profile_'))
    for (const key of profileKeys) {
      const val = db[key] || {}
      const candidateSlug = String(val.publicSlug || val.name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
      if (requestedSlug && candidateSlug === requestedSlug) {
        matchedProfile = val
        break
      }
    }
  }

  if (!matchedProfile && requesterUid && requestedSlug) {
    const mine = await getSetting(Setting, `profile_${requesterUid}`, null)
    const mySlug = mine ? String(mine.publicSlug || mine.name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') : ''
    if (mine && mySlug === requestedSlug) {
      matchedProfile = mine
    }
  }

  if (!matchedProfile) {
    const fallback = await getSetting(Setting, 'profile', {})
    const fallbackSlug = String(fallback.publicSlug || fallback.name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    if (fallback && (fallback.name || fallback.publicSlug) && (!requestedSlug || requestedSlug === fallbackSlug || requestedSlug === 'aarav-mehta' || requestedSlug === 'me')) {
      matchedProfile = fallback
    }
  }

  if (!matchedProfile) {
    throw new AppError('Public developer portfolio not found', 404)
  }

  const resolvedSlug = String(matchedProfile.publicSlug || matchedProfile.name || 'developer').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

  if (matchedProfile.links?.visibility === 'Private') {
    return {
      private: true,
      name: matchedProfile.name || '7CodeArena Member',
      message: 'This developer has set their public profile visibility to Private.'
    }
  }

  const ownerUid = matchedProfile.ownerUid || null
  let submissions = []
  let resumes = []
  if (isConnected) {
    try {
      submissions = ownerUid
        ? cleanAll(await Submission.find({ candidateUid: ownerUid }).lean())
        : []
      resumes = ownerUid
        ? cleanAll(await Resume.find({ ownerUid }).lean())
        : []
    } catch {
      submissions = ownerUid ? getLocalCollection('submissions').filter((s) => String(s.candidateUid) === String(ownerUid)) : []
      resumes = ownerUid ? getLocalCollection('resumes').filter((r) => String(r.ownerUid) === String(ownerUid)) : []
    }
  } else {
    submissions = ownerUid ? getLocalCollection('submissions').filter((s) => String(s.candidateUid) === String(ownerUid)) : []
    resumes = ownerUid ? getLocalCollection('resumes').filter((r) => String(r.ownerUid) === String(ownerUid)) : []
  }

  // Strip sensitive personal contact/government ID fields from public responses
  return {
    private: false,
    publicSlug: resolvedSlug,
    name: matchedProfile.name || '7CodeArena Developer',
    headline: matchedProfile.headline || '',
    city: matchedProfile.city || '',
    about: matchedProfile.about || '',
    education: matchedProfile.education || {},
    skills: Array.isArray(matchedProfile.skills) ? matchedProfile.skills : [],
    experience: Array.isArray(matchedProfile.experience) ? matchedProfile.experience : [],
    projects: Array.isArray(matchedProfile.projects) ? matchedProfile.projects : [],
    links: matchedProfile.links || {},
    verifiedAssessments: submissions.map(({ candidateEmail: _e, ...rest }) => rest),
    resumesCount: resumes.length
  }
}
