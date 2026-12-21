import { wrap } from '../utils/response.js'
import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, paginateItems } from '../utils/pagination.js'
import { isPrivilegedAdmin } from '../utils/ownership.js'
import {
  listCompanyTeamMembers,
  inviteTeamMemberRecord,
  updateTeamMemberRecord,
  removeTeamMemberRecord,
  getCompanySettings,
  updateCompanySettings,
  getCompanySubscription,
  updateCompanySubscription,
  getUserPreferences,
  updateUserPreferences,
  listUserReferrals,
  createReferralRecord,
  deleteReferralRecord,
  listFaqs,
  createFaqRecord,
  updateFaqRecord,
  deleteFaqRecord
} from '../services/platformExtrasService.js'

// Company Team Members
export const getTeamMembers = wrap(async (req, res) => {
  const members = await listCompanyTeamMembers(req.user, req.query || {})
  const hasPaging = req.query?.page !== undefined || req.query?.limit !== undefined
  const paged = paginateItems(members, req.query || {}, {
    defaultLimit: hasPaging ? DEFAULT_PAGE_SIZE : MAX_PAGE_SIZE,
    maxLimit: MAX_PAGE_SIZE
  })
  return res.json({ success: true, members: paged.items, total: members.length, pagination: { total: paged.total, page: paged.page, limit: paged.limit, totalPages: paged.totalPages } })
})

export const inviteTeamMember = wrap(async (req, res) => {
  const member = await inviteTeamMemberRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json({ success: true, message: 'Team member invited', member })
})

export const updateTeamMember = wrap(async (req, res) => {
  const member = await updateTeamMemberRecord(req.params.id, req.validatedBody || req.body || {}, req.user)
  return res.json({ success: true, message: 'Team member updated', member })
})

export const deleteTeamMember = wrap(async (req, res) => {
  await removeTeamMemberRecord(req.params.id, req.user)
  return res.json({ success: true, message: 'Team member removed' })
})

// Company Workspace Settings & Subscription
export const getSettings = wrap(async (req, res) => {
  const settings = await getCompanySettings(req.user)
  return res.json({ success: true, settings })
})

export const updateSettings = wrap(async (req, res) => {
  const settings = await updateCompanySettings(req.validatedBody || req.body || {}, req.user)
  return res.json({ success: true, message: 'Company settings saved', settings })
})

export const getSubscription = wrap(async (req, res) => {
  const subscription = await getCompanySubscription(req.user)
  return res.json({ success: true, subscription })
})

export const updateSubscription = wrap(async (req, res) => {
  const subscription = await updateCompanySubscription(req.validatedBody || req.body || {}, req.user)
  return res.json({ success: true, message: 'Subscription plan updated', subscription })
})

// User Preferences & Privacy
export const getPreferences = wrap(async (req, res) => {
  const preferences = await getUserPreferences(req.user)
  return res.json({ success: true, preferences })
})

export const updatePreferences = wrap(async (req, res) => {
  const preferences = await updateUserPreferences(req.validatedBody || req.body || {}, req.user)
  return res.json({ success: true, message: 'Preferences updated', preferences })
})

// Referrals
export const getReferrals = wrap(async (req, res) => {
  const referrals = await listUserReferrals(req.user, req.query || {})
  const hasPaging = req.query?.page !== undefined || req.query?.limit !== undefined
  const paged = paginateItems(referrals, req.query || {}, {
    defaultLimit: hasPaging ? DEFAULT_PAGE_SIZE : MAX_PAGE_SIZE,
    maxLimit: MAX_PAGE_SIZE
  })
  return res.json({ success: true, referrals: paged.items, total: referrals.length, pagination: { total: paged.total, page: paged.page, limit: paged.limit, totalPages: paged.totalPages } })
})

export const createReferral = wrap(async (req, res) => {
  const referral = await createReferralRecord(req.validatedBody || req.body || {}, req.user)
  return res.status(201).json({ success: true, message: 'Referral submitted', referral })
})

export const deleteReferral = wrap(async (req, res) => {
  await deleteReferralRecord(req.params.id, req.user)
  return res.json({ success: true, message: 'Referral deleted' })
})

// FAQs
export const getFaqs = wrap(async (req, res) => {
  const includeInactive = String(req.query?.includeInactive || '') === 'true' && isPrivilegedAdmin(req.user)
  const faqs = await listFaqs(req.query?.audience || '', { includeInactive })
  const hasPaging = req.query?.page !== undefined || req.query?.limit !== undefined
  const paged = paginateItems(faqs, req.query || {}, {
    defaultLimit: hasPaging ? DEFAULT_PAGE_SIZE : MAX_PAGE_SIZE,
    maxLimit: MAX_PAGE_SIZE
  })
  return res.json({ success: true, faqs: paged.items, total: faqs.length, pagination: { total: paged.total, page: paged.page, limit: paged.limit, totalPages: paged.totalPages } })
})

export const createFaq = wrap(async (req, res) => {
  const faq = await createFaqRecord(req.validatedBody || req.body || {}, req)
  return res.status(201).json({ success: true, message: 'FAQ added', faq })
})

export const updateFaq = wrap(async (req, res) => {
  const faq = await updateFaqRecord(req.params.id, req.validatedBody || req.body || {}, req)
  return res.json({ success: true, message: 'FAQ updated', faq })
})

export const deleteFaq = wrap(async (req, res) => {
  await deleteFaqRecord(req.params.id, req)
  return res.json({ success: true, message: 'FAQ deleted' })
})
