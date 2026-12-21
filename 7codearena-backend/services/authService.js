import ENV from '../config/env.js'
import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import { RECRUITER_DEFAULT_PERMISSIONS } from '../config/permissions.js'
import { ROLES, isRecruiterOrAdminRole } from '../config/roles.js'
import { Company, User } from '../models/index.js'
import { logAuthEvent } from '../utils/auditLogger.js'
import { AppError } from '../utils/errors.js'
import { getUserByUid, upsertUser } from '../utils/helpers.js'
import { getPlatformSettings } from './adminService.js'
import { isConnected } from '../config/db.js'
import { enqueueEmail } from './email/emailService.js'

export async function registerUserProfile(payload, firebaseUser = null, req = null) {
  const {
    uid: bodyUid,
    email,
    name,
    username,
    state,
    role = ROLES.JOB_SEEKER,
    companyName,
    photoURL
  } = payload

  const uid = bodyUid || firebaseUser?.uid || req?.user?.uid
  if (!uid) {
    throw new AppError('User UID is required for profile registration', 400)
  }

  const cleanEmail = String(email || '').trim().toLowerCase()
  const isSuperAdminEmail = Boolean(ENV.SUPERADMIN_EMAIL && cleanEmail === ENV.SUPERADMIN_EMAIL)
  const platformSettings = await getPlatformSettings()
  if (platformSettings.allowPublicRegistration === false && !isSuperAdminEmail) {
    const existingAccount = await getUserByUid(User, uid)
    if (!existingAccount) {
      throw new AppError('Public registration is currently disabled by an administrator.', 403)
    }
  }

  let finalRole = role
  let finalStatus = 'approved'
  let recruiterStatus = 'none'
  let permissions = []

  if (isSuperAdminEmail) {
    finalRole = 'superadmin'
    finalStatus = 'approved'
    recruiterStatus = 'approved'
  } else if (role === ROLES.ADMIN) {
    finalRole = role
    finalStatus = 'pending' // Admins always require superadmin approval
    recruiterStatus = 'pending'
    permissions = [...RECRUITER_DEFAULT_PERMISSIONS]
  } else if (role === ROLES.RECRUITER) {
    finalRole = role
    const needsApproval = platformSettings.requireRecruiterApproval !== false
    finalStatus = needsApproval ? 'pending' : 'approved'
    recruiterStatus = finalStatus
    permissions = [...RECRUITER_DEFAULT_PERMISSIONS]
  } else {
    finalRole = ROLES.JOB_SEEKER
    finalStatus = 'approved'
    recruiterStatus = 'none'
  }

  const resolvedCompanyName = isRecruiterOrAdminRole(finalRole)
    ? (companyName || `${name}'s Company`)
    : null

  let companyId = null
  if (isConnected && resolvedCompanyName && isRecruiterOrAdminRole(finalRole)) {
    try {
      const companyDoc = await Company.findOneAndUpdate(
        { ownerUid: uid },
        {
          $setOnInsert: {
            ownerUid: uid,
            name: resolvedCompanyName,
            hrEmail: cleanEmail,
            status: 'Pending'
          }
        },
        { new: true, upsert: true }
      ).lean()
      companyId = companyDoc?._id || null
    } catch {}
  }

  const userDoc = await upsertUser(User, uid, {
    uid,
    email: cleanEmail,
    emailId: cleanEmail,
    name,
    username: username || cleanEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24),
    location: state || '',
    role: finalRole,
    permissions,
    status: finalStatus,
    recruiterStatus,
    companyId,
    companyName: resolvedCompanyName,
    photoURL: photoURL || null,
    emailVerified: Boolean(firebaseUser?.email_verified)
  })

  if (isFirebaseConfigured && firebaseAuth) {
    firebaseAuth.setCustomUserClaims(uid, { role: finalRole, status: finalStatus }).catch((err) => {
      console.warn('Notice: Failed to set Firebase custom claims:', err.message)
    })
  }

  await logAuthEvent({
    action: 'REGISTER_PROFILE',
    req,
    user: userDoc._id || uid,
    emailId: cleanEmail,
    username: userDoc.username || name,
    success: true,
    metadata: { role: finalRole, status: finalStatus }
  })

  if (cleanEmail) {
    await enqueueEmail({
      recipientUid: uid,
      to: cleanEmail,
      template: 'verification',
      unsubscribeOverride: true,
      dedupKey: `auth-verify:${uid}`,
      data: {
        recipientName: name || 'User',
        targetName: resolvedCompanyName || cleanEmail,
        status: firebaseUser?.email_verified ? 'Verified' : 'Pending Verification'
      }
    }).catch(() => {})
  }

  return userDoc
}

export function buildCurrentUserPayload(user, firebaseUser = null) {
  if (!user) {
    throw new AppError('Unauthorized', 401)
  }
  return {
    ...user,
    emailVerified: Boolean(firebaseUser?.email_verified || user.emailVerified)
  }
}

export async function updateCurrentUserProfile(currentUser, updates) {
  const allowed = {}
  if (updates.name !== undefined) allowed.name = updates.name
  if (updates.photoURL !== undefined) allowed.photoURL = updates.photoURL
  if (updates.headline !== undefined) allowed.work = updates.headline
  if (updates.location !== undefined) allowed.location = updates.location
  if (updates.summary !== undefined) allowed.summary = updates.summary
  if (Array.isArray(updates.skills)) allowed.skills = updates.skills
  if (updates.companyName !== undefined && isRecruiterOrAdminRole(currentUser.role)) {
    allowed.companyName = updates.companyName
  }

  return upsertUser(User, currentUser.uid, allowed)
}
