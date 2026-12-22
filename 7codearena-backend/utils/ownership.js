import { isAdminRole, isSuperAdminRole } from '../config/roles.js'
import { sameId } from '../services/storageService.js'

export const SYSTEM_DEMO_OWNER_UID = 'seed_company_uid'
export const SYSTEM_DEMO_COMPANY_ID = 'system-demo-company'
export const SYSTEM_DEMO_COMPANY_NAME = '7CodeArena Demo Workspace'

export function isSystemDemoOrUntaggedRecord(record) {
  if (!record || typeof record !== 'object') return false
  if (record.isDemoSeed === true) return true
  if (String(record.companyId || '') === SYSTEM_DEMO_COMPANY_ID) return true
  if (String(record.ownerUid || '') === SYSTEM_DEMO_OWNER_UID) return true
  return !record.ownerUid && !record.companyId && !record.companyName
}

export function isPrivilegedAdmin(user) {
  return Boolean(user && (isAdminRole(user.role) || isSuperAdminRole(user.role)))
}

export function normalizeCompanyName(value) {
  return String(value || '').trim().toLowerCase()
}

export function getUserIdentifiers(user) {
  return [user?.uid, user?._id].filter(Boolean).map(String)
}

export function doesJobBelongToRecruiter(job, user) {
  if (!job || !user) return false
  if (isPrivilegedAdmin(user)) return true

  const userUids = getUserIdentifiers(user)
  if (job.createdBy && userUids.includes(String(job.createdBy))) {
    return true
  }
  if (job.ownerUid && userUids.includes(String(job.ownerUid))) {
    return true
  }
  if (user.companyId && job.companyId && sameId(job.companyId, user.companyId)) {
    return true
  }
  // Only fall back to companyName when neither UID nor companyId distinguishes another owner
  if (!job.createdBy && !job.ownerUid && !job.companyId) {
    return false
  }
  if (user.companyId && job.companyId && !sameId(job.companyId, user.companyId)) {
    return false
  }
  const userCompany = normalizeCompanyName(user.companyName)
  const jobCompany = normalizeCompanyName(job.company)
  if (!job.createdBy && userCompany && jobCompany && userCompany === jobCompany) {
    return true
  }
  return false
}

export function doesRecordBelongToCompany(record, user) {
  if (!record || !user) return false
  if (isPrivilegedAdmin(user)) return true

  const userUids = getUserIdentifiers(user)
  if (record.ownerUid && userUids.includes(String(record.ownerUid))) return true
  if (record.createdBy && userUids.includes(String(record.createdBy))) return true
  if (user.companyId && record.companyId && sameId(record.companyId, user.companyId)) return true

  const userCompany = normalizeCompanyName(user.companyName)
  const recCompany = normalizeCompanyName(record.companyName || record.company)
  if (userCompany && recCompany && userCompany === recCompany) return true

  return false
}

export function doesRecordBelongToUser(record, user) {
  if (!record || !user) return false
  const userUids = getUserIdentifiers(user)
  const email = String(user.email || user.emailId || '').trim().toLowerCase()

  const uidCandidates = [
    record.ownerUid,
    record.userId,
    record.recipientUid,
    record.candidateUid,
    record.applicant,
    record.senderId
  ].filter(Boolean).map(String)

  if (uidCandidates.some((id) => userUids.includes(id))) {
    return true
  }
  if (Array.isArray(record.participantUids) && record.participantUids.some((id) => userUids.includes(String(id)))) {
    return true
  }
  if (email) {
    const emailCandidates = [record.candidateEmail, record.email, record.userEmail]
      .filter(Boolean)
      .map((e) => String(e).trim().toLowerCase())
    if (emailCandidates.includes(email)) return true
  }
  return false
}
