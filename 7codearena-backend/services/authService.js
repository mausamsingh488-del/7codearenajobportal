import ENV from '../config/env.js'
import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import { ADMIN_DEFAULT_PERMISSIONS, RECRUITER_DEFAULT_PERMISSIONS } from '../config/permissions.js'
import { ROLES, isRecruiterOrAdminRole } from '../config/roles.js'
import { Company, User } from '../models/index.js'
import { logAuthEvent } from '../utils/auditLogger.js'
import { AppError } from '../utils/errors.js'
import { getUserByUid, upsertUser } from '../utils/helpers.js'
import { getPlatformSettings } from './adminService.js'
import { isConnected } from '../config/db.js'
import { enqueueEmail } from './email/emailService.js'
import { revokeUserTokens } from '../utils/tokenRevocation.js'

export async function registerUserProfile(payload, firebaseUser = null, req = null) {
  const {
    email,
    name,
    username,
    state,
    role = ROLES.JOB_SEEKER,
    companyName,
    photoURL
  } = payload

  // Always derive UID from the verified auth token — never trust a body-supplied UID.
  const uid = firebaseUser?.uid || req?.user?.uid
  if (!uid) {
    throw new AppError('User UID is required for profile registration', 400)
  }

  const cleanEmail = String(firebaseUser?.email || email || '').trim().toLowerCase()
  const isVerifiedEmail = firebaseUser?.email_verified === true
  const isSuperAdminEmail = Boolean(ENV.SUPERADMIN_EMAIL && cleanEmail === ENV.SUPERADMIN_EMAIL && isVerifiedEmail)
  const platformSettings = await getPlatformSettings()
  const existingAccount = await getUserByUid(User, uid)
  if (platformSettings.allowPublicRegistration === false && !isSuperAdminEmail && !existingAccount) {
    throw new AppError('Public registration is currently disabled by an administrator.', 403)
  }

  let finalRole = role
  let finalStatus = 'approved'
  let recruiterStatus = 'none'
  let permissions = []

  if (isSuperAdminEmail) {
    finalRole = 'superadmin'
    finalStatus = 'approved'
    recruiterStatus = 'approved'
  } else if (existingAccount) {
    // Re-registration must never alter existing role, approval status, permissions, or company linkage.
    finalRole = existingAccount.role || ROLES.JOB_SEEKER
    finalStatus = existingAccount.status || 'approved'
    recruiterStatus = existingAccount.recruiterStatus || 'none'
    permissions = Array.isArray(existingAccount.permissions) ? existingAccount.permissions : []
  } else if (role === ROLES.ADMIN) {
    finalRole = role
    finalStatus = 'pending' // Admin signup requests always start pending until superadmin approves
    recruiterStatus = 'pending'
    permissions = [...ADMIN_DEFAULT_PERMISSIONS]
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
    ? (existingAccount?.companyName || companyName || `${name}'s Company`)
    : null

  let companyId = existingAccount?.companyId || null
  if (!existingAccount && isConnected && resolvedCompanyName && isRecruiterOrAdminRole(finalRole)) {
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
    email: existingAccount?.email || cleanEmail,
    emailId: existingAccount?.emailId || cleanEmail,
    name,
    username: username || existingAccount?.username || cleanEmail.split('@')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24),
    location: state || '',
    role: finalRole,
    permissions,
    status: finalStatus,
    recruiterStatus,
    companyId,
    companyName: resolvedCompanyName,
    photoURL: photoURL || null,
    emailVerified: Boolean(firebaseUser?.email_verified || existingAccount?.emailVerified)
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

export async function logoutCurrentSession(user = null, req = null) {
  if (!user?.uid) {
    throw new AppError('Unauthorized', 401)
  }
  await revokeUserTokens(user.uid, { activeToken: req?.rawAuthToken || null })
  await logAuthEvent({
    action: 'LOGOUT',
    req,
    user: user._id || user.uid,
    emailId: user.email || '',
    username: user.username || user.name || 'User',
    success: true
  }).catch(() => {})
  return { success: true, message: 'Signed out and session tokens revoked.' }
}

export async function requestVerificationResend(user = null) {
  if (!user?.uid) throw new AppError('Unauthorized', 401)
  const cleanEmail = String(user.email || user.emailId || '').trim().toLowerCase()
  if (cleanEmail) {
    await enqueueEmail({
      recipientUid: user.uid,
      to: cleanEmail,
      template: 'verification',
      unsubscribeOverride: true,
      dedupKey: `auth-verify-resend:${user.uid}:${Math.floor(Date.now() / 60000)}`,
      data: {
        recipientName: user.name || 'User',
        targetName: user.companyName || 'Your Account',
        status: user.emailVerified ? 'Verified' : 'Pending Verification'
      }
    }).catch(() => {})
  }
  // Uniform generic response avoids exposing account verification metadata unnecessarily
  return {
    success: true,
    message: 'If your account requires verification, verification instructions have been queued.'
  }
}

export async function requestPasswordReset(email = '') {
  const cleanEmail = String(email || '').trim().toLowerCase()
  // Do not disclose whether an account exists for the requested email (no user enumeration)
  if (cleanEmail && isFirebaseConfigured && firebaseAuth) {
    await firebaseAuth.generatePasswordResetLink(cleanEmail).catch(() => null)
  }
  return {
    success: true,
    message: 'If an account matches that email address, password reset instructions have been processed.'
  }
}
