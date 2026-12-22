import { Company, FAQ, Referral, Setting, TeamMember, User } from '../models/index.js'
import { isConnected } from '../config/db.js'
import { AppError } from '../utils/errors.js'
import { clean, cleanAll, getLocalCollection, getSetting, NEWEST_FIRST, saveLocalCollection, setSetting, stripId } from '../utils/helpers.js'
import { createInCollection, deleteByAnyId, findByAnyId, listCollection, sameId, updateByAnyId } from './storageService.js'
import { doesRecordBelongToCompany, isPrivilegedAdmin } from '../utils/ownership.js'
import { logAdminAction } from '../utils/auditLogger.js'
import { getCompanyProfile } from './recruiterService.js'
import { enqueueEmail } from './email/emailService.js'

const DEFAULT_FAQS = [
  {
    id: 1,
    category: 'Applications',
    question: 'How do I apply for a job?',
    answer: 'Open any verified job in Find Jobs, choose View & Apply, select your uploaded resume, and submit.',
    audience: 'seeker',
    order: 1,
    isActive: true
  },
  {
    id: 2,
    category: 'ATS & Matching',
    question: 'How is my ATS & match score calculated?',
    answer: 'Match scores compare your My Profile technical skills, preferred location, and resume completeness with live job requirements.',
    audience: 'seeker',
    order: 2,
    isActive: true
  },
  {
    id: 3,
    category: 'Privacy',
    question: 'Who can see my uploaded documents?',
    answer: 'Only verified recruiters for roles you explicitly apply to can view your submitted resume.',
    audience: 'all',
    order: 3,
    isActive: true
  }
]

const DEFAULT_PREFERENCES = {
  emailAlerts: true,
  inAppUpdates: true,
  interviewReminders: true,
  publicPortfolioVisible: true,
  allowRecruiterInvites: true
}

const DEFAULT_COMPANY_SETTINGS = {
  workspaceName: 'Talent Team',
  autoShortlistThreshold: 75,
  defaultExpiryDays: 30,
  notifyOnApply: true,
  notifyOnExpiry: true,
  timezone: 'Asia/Kolkata'
}

// ============================================================================
// TEAM MEMBERS
// ============================================================================

export async function listCompanyTeamMembers(user, filters = {}) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const all = await listCollection(TeamMember, 'teamMembers', { newest: true })
  let list = isPrivilegedAdmin(user)
    ? all
    : all.filter((m) => String(m.ownerUid) === String(user.uid) || doesRecordBelongToCompany(m, user))

  const roleFilter = String(filters.role || '').trim()
  if (roleFilter && roleFilter.toLowerCase() !== 'all') {
    list = list.filter((m) => String(m.role || '').toLowerCase() === roleFilter.toLowerCase())
  }
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((m) => `${m.name || ''} ${m.email || ''} ${m.role || ''}`.toLowerCase().includes(q))
  }
  return list
}

export async function inviteTeamMemberRecord(body = {}, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const all = await listCollection(TeamMember, 'teamMembers', { newest: true })
  const normalizedEmail = String(body.email || '').trim().toLowerCase()
  const existingInCompany = all.find(
    (m) =>
      String(m.email || '').trim().toLowerCase() === normalizedEmail &&
      (String(m.ownerUid) === String(user.uid) || doesRecordBelongToCompany(m, user))
  )
  if (existingInCompany) {
    throw new AppError('A team member with this email already exists in your company workspace.', 400)
  }
  const maxId = all.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0)
  const role = body.role || 'Reviewer'
  const defaultAccess =
    role === 'Admin' ? 'Full Workspace' : role === 'Interviewer' ? 'Applicants & Interviews' : 'Applicants & Jobs'

  const member = {
    id: maxId + 1,
    ownerUid: user.uid,
    companyId: user.companyId || null,
    companyName: user.companyName || 'Employer Workspace',
    name: body.name,
    email: normalizedEmail,
    role,
    access: body.access || defaultAccess,
    inviteStatus: 'Pending',
    invitedByUid: user.uid,
    createdAt: new Date().toISOString()
  }
  const createdMember = await createInCollection(TeamMember, 'teamMembers', member, { prepend: true })
  if (member.email) {
    await enqueueEmail({
      to: member.email,
      template: 'team_invite',
      dedupKey: `team-invite:${createdMember?.id ?? member.id}:${member.email}`,
      data: {
        memberName: member.name,
        companyName: member.companyName,
        role: member.role,
        inviterName: user.name || 'Workspace Admin'
      }
    }).catch(() => {})
  }
  return createdMember
}

export async function updateTeamMemberRecord(id, body = {}, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(TeamMember, 'teamMembers', id)
  if (!existing) throw new AppError('Team member not found.', 404)
  if (!isPrivilegedAdmin(user) && String(existing.ownerUid) !== String(user.uid) && !doesRecordBelongToCompany(existing, user)) {
    throw new AppError('Access denied: team member belongs to another company.', 403)
  }
  const safeUpdates = {}
  for (const field of ['role', 'access', 'inviteStatus']) {
    if (body[field] !== undefined) safeUpdates[field] = body[field]
  }
  return updateByAnyId(TeamMember, 'teamMembers', id, safeUpdates)
}

export async function removeTeamMemberRecord(id, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(TeamMember, 'teamMembers', id)
  if (!existing) throw new AppError('Team member not found.', 404)
  if (!isPrivilegedAdmin(user) && String(existing.ownerUid) !== String(user.uid) && !doesRecordBelongToCompany(existing, user)) {
    throw new AppError('Access denied: team member belongs to another company.', 403)
  }
  return deleteByAnyId(TeamMember, 'teamMembers', id)
}

// ============================================================================
// COMPANY SETTINGS & SUBSCRIPTION
// ============================================================================

export async function getCompanySettings(user) {
  const company = await getCompanyProfile(user)
  return {
    ...DEFAULT_COMPANY_SETTINGS,
    workspaceName: company.name || user.companyName || DEFAULT_COMPANY_SETTINGS.workspaceName,
    ...(company.settings || {})
  }
}

export async function updateCompanySettings(body = {}, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const current = await getCompanySettings(user)
  const safeUpdates = {}
  for (const field of ['workspaceName', 'autoShortlistThreshold', 'defaultExpiryDays', 'notifyOnApply', 'notifyOnExpiry', 'timezone']) {
    if (body[field] !== undefined) safeUpdates[field] = body[field]
  }
  const nextSettings = { ...current, ...safeUpdates }

  if (isConnected) {
    try {
      await Company.findOneAndUpdate(
        { ownerUid: user.uid },
        { $set: { settings: nextSettings, ownerUid: user.uid } },
        { new: true, upsert: true }
      )
    } catch {}
  }

  const companySetting = await getCompanyProfile(user)
  await setSetting(Setting, `company_${user.uid}`, { ...companySetting, settings: nextSettings })
  return nextSettings
}

export async function getCompanySubscription(user) {
  const company = await getCompanyProfile(user)
  return company.subscription || { plan: 'Starter', status: 'Active', updatedAt: null }
}

export async function updateCompanySubscription(body = {}, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  if (!isPrivilegedAdmin(user)) {
    throw new AppError('Only administrators can update subscription plans.', 403)
  }
  const targetOwnerUid = String(body.ownerUid || body.companyOwnerUid || user.uid)
  const subscription = {
    plan: body.plan,
    status: 'Active',
    updatedAt: new Date().toISOString(),
    updatedByUid: user.uid
  }

  if (isConnected) {
    try {
      await Company.findOneAndUpdate(
        { ownerUid: targetOwnerUid },
        { $set: { subscription, ownerUid: targetOwnerUid } },
        { new: true, upsert: true }
      )
    } catch {}
  }

  const companySetting = await getCompanyProfile({ ...user, uid: targetOwnerUid })
  await setSetting(Setting, `company_${targetOwnerUid}`, { ...companySetting, subscription })
  await logAdminAction({
    action: 'SUBSCRIPTION_UPDATED',
    user: user.uid,
    emailId: user.email || '',
    username: user.name || '',
    metadata: { targetOwnerUid, plan: body.plan }
  }).catch(() => {})
  return subscription
}

// ============================================================================
// USER PREFERENCES & PRIVACY
// ============================================================================

export async function getUserPreferences(user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  if (isConnected) {
    try {
      const dbUser = await User.findOne({ uid: user.uid }).lean()
      if (dbUser?.preferences) {
        return { ...DEFAULT_PREFERENCES, ...dbUser.preferences }
      }
    } catch {}
  }
  const saved = await getSetting(Setting, `prefs_${user.uid}`, {})
  return { ...DEFAULT_PREFERENCES, ...saved }
}

export async function updateUserPreferences(body = {}, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const current = await getUserPreferences(user)
  const safeUpdates = {}
  for (const field of ['emailAlerts', 'inAppUpdates', 'interviewReminders', 'publicPortfolioVisible', 'allowRecruiterInvites']) {
    if (body[field] !== undefined) safeUpdates[field] = body[field]
  }
  const nextPrefs = { ...current, ...safeUpdates }

  if (isConnected) {
    try {
      await User.findOneAndUpdate({ uid: user.uid }, { $set: { preferences: nextPrefs } }, { strict: false })
    } catch {}
  }
  await setSetting(Setting, `prefs_${user.uid}`, nextPrefs)
  return nextPrefs
}

// ============================================================================
// REFERRALS
// ============================================================================

export async function listUserReferrals(user, filters = {}) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const all = await listCollection(Referral, 'referrals', { newest: true })
  let list = isPrivilegedAdmin(user)
    ? all
    : all.filter((r) => String(r.referrerUid) === String(user.uid))
  const statusFilter = String(filters.status || '').trim()
  if (statusFilter && statusFilter.toLowerCase() !== 'all') {
    list = list.filter((r) => String(r.status || '').toLowerCase() === statusFilter.toLowerCase())
  }
  const q = String(filters.q || filters.search || '').trim().toLowerCase()
  if (q) {
    list = list.filter((r) => `${r.candidateName || ''} ${r.candidateEmail || ''} ${r.role || ''} ${r.company || ''}`.toLowerCase().includes(q))
  }
  return list
}

export async function createReferralRecord(body = {}, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const all = await listCollection(Referral, 'referrals', { newest: true })
  const maxId = all.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0)
  const item = {
    id: maxId + 1,
    referrerUid: user.uid,
    candidateName: String(body.candidateName || body.name).trim(),
    candidateEmail: String(body.candidateEmail || body.email).trim().toLowerCase(),
    role: body.role,
    jobId: body.jobId ?? null,
    company: body.company || '7CodeArena Partner',
    status: 'Invited',
    reward: '₹5,000',
    date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    createdAt: new Date().toISOString()
  }
  return createInCollection(Referral, 'referrals', item, { prepend: true })
}

export async function deleteReferralRecord(id, user) {
  if (!user?.uid) throw new AppError('Authentication required.', 401)
  const existing = await findByAnyId(Referral, 'referrals', id)
  if (!existing) throw new AppError('Referral record not found.', 404)
  if (!isPrivilegedAdmin(user) && String(existing.referrerUid) !== String(user.uid)) {
    throw new AppError('Access denied: you can only delete your own referral.', 403)
  }
  return deleteByAnyId(Referral, 'referrals', id)
}

// ============================================================================
// FAQs
// ============================================================================

export async function listFaqs(audience = '', { includeInactive = false } = {}) {
  let rows = []
  if (isConnected) {
    try {
      const q = includeInactive ? {} : { isActive: { $ne: false } }
      rows = cleanAll(await FAQ.find(q).sort({ order: 1, _id: 1 }).lean())
    } catch {
      rows = getLocalCollection('faqs')
    }
  } else {
    rows = getLocalCollection('faqs')
  }

  if (!rows.length) {
    rows = DEFAULT_FAQS
  }

  if (!includeInactive) {
    rows = rows.filter((f) => f.isActive !== false)
  }

  if (audience && audience !== 'all') {
    const target = audience.toLowerCase()
    rows = rows.filter((f) => f.audience === 'all' || String(f.audience || '').toLowerCase() === target)
  }
  return rows
}

async function ensureFaqsPersisted() {
  const existing = getLocalCollection('faqs')
  if (!isConnected && !existing.length) {
    saveLocalCollection('faqs', DEFAULT_FAQS)
  } else if (isConnected) {
    try {
      const count = await FAQ.countDocuments()
      if (count === 0) await FAQ.insertMany(DEFAULT_FAQS)
    } catch {}
  }
}

export async function createFaqRecord(body = {}, req = null) {
  await ensureFaqsPersisted()
  const existing = await listFaqs('all', { includeInactive: true })
  const maxId = existing.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0)
  const faq = {
    id: maxId + 1,
    category: body.category || 'General',
    question: body.question,
    answer: body.answer,
    audience: body.audience || 'all',
    order: Number(body.order) || existing.length + 1,
    isActive: true,
    createdAt: new Date().toISOString()
  }
  const created = await createInCollection(FAQ, 'faqs', faq, { prepend: false })
  await logAdminAction({
    action: 'FAQ_CREATED',
    req,
    metadata: { faqId: created.id, question: created.question }
  }).catch(() => {})
  return created
}

export async function updateFaqRecord(id, body = {}, req = null) {
  await ensureFaqsPersisted()
  const existing = await findByAnyId(FAQ, 'faqs', id)
  if (!existing) throw new AppError('FAQ not found.', 404)
  const safeUpdates = { updatedAt: new Date().toISOString() }
  for (const field of ['category', 'question', 'answer', 'audience', 'order', 'isActive']) {
    if (body[field] !== undefined) safeUpdates[field] = body[field]
  }
  const updated = await updateByAnyId(FAQ, 'faqs', id, safeUpdates)
  await logAdminAction({
    action: 'FAQ_UPDATED',
    req,
    metadata: { faqId: id, isActive: updated?.isActive }
  }).catch(() => {})
  return updated
}

export async function deleteFaqRecord(id, req = null) {
  await ensureFaqsPersisted()
  const deleted = await deleteByAnyId(FAQ, 'faqs', id)
  if (!deleted) throw new AppError('FAQ not found.', 404)
  await logAdminAction({
    action: 'FAQ_DELETED',
    req,
    metadata: { faqId: id }
  }).catch(() => {})
  return deleted
}
