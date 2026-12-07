import { z } from 'zod'
import { User } from '../models/index.js'
import { firebaseAuth, isFirebaseConfigured } from '../config/firebase.js'
import { upsertUser } from '../utils/helpers.js'

const registerSchema = z.object({
  uid: z.string().min(1, 'UID is required'),
  email: z.string().email('Invalid email address'),
  name: z.string().min(1, 'Name is required'),
  role: z.enum(['user', 'admin']).default('user'), // NEVER accept 'superadmin' from the client
  companyName: z.string().optional().nullable(),
  photoURL: z.string().optional().nullable()
})

const updateProfileSchema = z.object({
  name: z.string().min(1).optional(),
  companyName: z.string().optional().nullable(),
  photoURL: z.string().optional().nullable()
})

// POST /api/auth/register-profile
export const registerProfile = async (req, res) => {
  try {
    const parseResult = registerSchema.safeParse(req.body)
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors
      })
    }

    const { uid, email, name, role, companyName, photoURL } = parseResult.data
    const superadminEmail = (process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase()
    const cleanEmail = email.trim().toLowerCase()

    // Determine actual role and approval status
    let finalRole = role
    let finalStatus = 'approved'

    if (superadminEmail && cleanEmail === superadminEmail) {
      finalRole = 'superadmin'
      finalStatus = 'approved'
    } else if (role === 'admin') {
      finalRole = 'admin'
      finalStatus = 'pending' // Admin / Recruiter accounts require superadmin approval
    } else {
      finalRole = 'user'
      finalStatus = 'approved'
    }

    // Upsert user in storage (MongoDB or resilient local fallback)
    const userDoc = await upsertUser(User, uid, {
      uid,
      email: cleanEmail,
      name,
      role: finalRole,
      status: finalStatus,
      companyName: finalRole === 'admin' ? (companyName || `${name}'s Company`) : null,
      photoURL: photoURL || null,
      emailVerified: req.firebaseUser?.email_verified || false
    })

    // Set custom claims on Firebase user record if SDK is configured
    if (isFirebaseConfigured && firebaseAuth) {
      try {
        await firebaseAuth.setCustomUserClaims(uid, {
          role: finalRole,
          status: finalStatus
        })
      } catch (claimsErr) {
        console.warn('Notice: Failed to set Firebase custom claims:', claimsErr.message)
      }
    }

    return res.status(201).json({
      message: 'Profile registered successfully',
      user: userDoc
    })
  } catch (error) {
    console.error('Error in registerProfile:', error)
    return res.status(500).json({ error: 'Failed to register profile', message: error.message })
  }
}

// GET /api/auth/me
export const getMe = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    // Refresh emailVerified status from Firebase token if available
    const isEmailVerified = req.firebaseUser?.email_verified || req.user.emailVerified || false

    const responseUser = {
      ...req.user,
      emailVerified: isEmailVerified
    }

    return res.json({ user: responseUser })
  } catch (error) {
    console.error('Error in getMe:', error)
    return res.status(500).json({ error: 'Failed to get user profile', message: error.message })
  }
}

// PATCH /api/auth/profile
export const updateProfile = async (req, res) => {
  try {
    const parseResult = updateProfileSchema.safeParse(req.body)
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parseResult.error.flatten().fieldErrors
      })
    }

    const { name, companyName, photoURL } = parseResult.data
    const updates = {}
    if (name !== undefined) updates.name = name
    if (photoURL !== undefined) updates.photoURL = photoURL
    if (companyName !== undefined && req.user.role === 'admin') {
      updates.companyName = companyName
    }

    const updatedUser = await upsertUser(User, req.user.uid, updates)

    return res.json({ message: 'Profile updated', user: updatedUser })
  } catch (error) {
    console.error('Error in updateProfile:', error)
    return res.status(500).json({ error: 'Failed to update profile', message: error.message })
  }
}

