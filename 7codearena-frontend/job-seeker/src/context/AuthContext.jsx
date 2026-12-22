import React, { createContext, useContext, useState, useEffect } from 'react'
import {
  auth,
  googleProvider,
  isFirebaseConfigured,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  onAuthStateChanged
} from '../utils/firebase.js'
import { api } from '../utils/api.js'
import { isLocalDevAutoSessionActive } from '../config/featureFlags.js'

const DEV_SIGNED_OUT_KEY = '7ca_dev_signed_out'
const DEV_PREVIEW_USER = {
  uid: 'usr_superadmin',
  email: 'mausamsingh488@gmail.com',
  name: 'Mausam Singh',
  role: 'superadmin',
  status: 'approved',
  recruiterStatus: 'approved',
  companyName: '7CodeArena Technologies',
  emailVerified: true
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)

  // Refresh profile from backend /api/auth/me
  const refreshProfile = async () => {
    try {
      const res = await api.getMe()
      if (res && res.user) {
        setUserProfile(res.user)
        return res.user
      }
    } catch (err) {
      console.warn('Could not fetch user profile:', err.message)
    }
    return null
  }

  // Setup Firebase Auth state listener
  useEffect(() => {
    let unsubscribe = () => {}

    if (isFirebaseConfigured && auth) {
      unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
        setLoading(true)
        if (fbUser) {
          try {
            const token = await fbUser.getIdToken()
            api.setAuthToken(token)
            setCurrentUser(fbUser)

            // Fetch backend MongoDB user
            let profile = await refreshProfile()

            // If user exists in Firebase but not in DB yet (e.g. freshly created or Google login)
            if (!profile) {
              const reg = await api.registerProfile({
                uid: fbUser.uid,
                email: fbUser.email,
                name: fbUser.displayName || fbUser.email.split('@')[0],
                role: 'user',
                photoURL: fbUser.photoURL
              })
              if (reg && reg.user) setUserProfile(reg.user)
            }
          } catch (err) {
            console.error('Error during auth state change:', err)
          }
        } else {
          api.setAuthToken(null)
          setCurrentUser(null)
          setUserProfile(null)
        }
        setLoading(false)
      })
    } else {
      // Dev mock mode fallback when Firebase credentials are not in .env
      const cached = localStorage.getItem('7ca_mock_auth')
      if (cached) {
        try {
          const parsed = JSON.parse(cached)
          const verifiedFlag = parsed.emailVerified !== false ? 'verified' : 'unverified'
          const mockToken = `mock-token:${parsed.uid}:${parsed.email}:${parsed.role || 'user'}:${verifiedFlag}`
          api.setAuthToken(mockToken)
          setCurrentUser({
            uid: parsed.uid,
            email: parsed.email,
            displayName: parsed.name,
            emailVerified: parsed.emailVerified !== false
          })
          setUserProfile(parsed)
        } catch {
          localStorage.removeItem('7ca_mock_auth')
        }
      } else if (isLocalDevAutoSessionActive() && localStorage.getItem(DEV_SIGNED_OUT_KEY) !== '1') {
        const devToken = `mock-token:${DEV_PREVIEW_USER.uid}:${DEV_PREVIEW_USER.email}:${DEV_PREVIEW_USER.role}:verified`
        api.setAuthToken(devToken)
        setCurrentUser({
          uid: DEV_PREVIEW_USER.uid,
          email: DEV_PREVIEW_USER.email,
          displayName: DEV_PREVIEW_USER.name,
          emailVerified: true
        })
        setUserProfile(DEV_PREVIEW_USER)
      }
      setLoading(false)
    }

    return () => unsubscribe()
  }, [])

  // 1. Sign Up with Email & Password
  const signup = async ({ email, password, name, role = 'user', companyName = '' }) => {
    setAuthError(null)
    localStorage.removeItem(DEV_SIGNED_OUT_KEY)

    if (isFirebaseConfigured && auth) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password)
        const fbUser = cred.user

        // Send email verification
        try {
          await sendEmailVerification(fbUser)
        } catch (verErr) {
          console.warn('Verification email send notice:', verErr.message)
        }

        // Get ID token and register profile in MongoDB
        const token = await fbUser.getIdToken()
        api.setAuthToken(token)

        const regRes = await api.registerProfile({
          uid: fbUser.uid,
          email: fbUser.email,
          name,
          role,
          companyName: (role === 'recruiter' || role === 'admin') ? companyName : undefined,
          photoURL: fbUser.photoURL
        })

        setCurrentUser(fbUser)
        setUserProfile(regRes.user)
        return { success: true, user: regRes.user }
      } catch (err) {
        setAuthError(err.message)
        throw err
      }
    } else {
      // Mock mode registration
      const cleanEmail = email.trim().toLowerCase()
      const isSuperadmin = cleanEmail === 'mausamsingh488@gmail.com'
      const assignedRole = isSuperadmin ? 'superadmin' : role
      const assignedStatus = isSuperadmin ? 'approved' : ((role === 'recruiter' || role === 'admin') ? 'pending' : 'approved')
      const uid = 'usr_' + Date.now()
      const mockToken = `mock-token:${uid}:${cleanEmail}:${assignedRole}`
      api.setAuthToken(mockToken)

      const regRes = await api.registerProfile({
        uid,
        email: cleanEmail,
        name,
        role: assignedRole === 'superadmin' ? 'user' : assignedRole, // Superadmin auto-elevated by backend
        companyName: (role === 'recruiter' || role === 'admin') ? companyName : undefined
      })

      const finalUser = regRes.user || {
        uid,
        email: cleanEmail,
        name,
        role: assignedRole,
        status: assignedStatus,
        recruiterStatus: (role === 'recruiter' || role === 'admin') ? 'pending' : 'none',
        companyName: (role === 'recruiter' || role === 'admin') ? companyName : null,
        emailVerified: true
      }

      localStorage.setItem('7ca_mock_auth', JSON.stringify(finalUser))
      setCurrentUser({
        uid,
        email: cleanEmail,
        displayName: name,
        emailVerified: true
      })
      setUserProfile(finalUser)
      return { success: true, user: finalUser }
    }
  }

  // 2. Login with Email & Password
  const login = async ({ email, password }) => {
    setAuthError(null)
    localStorage.removeItem(DEV_SIGNED_OUT_KEY)

    if (isFirebaseConfigured && auth) {
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password)
        const fbUser = cred.user
        const token = await fbUser.getIdToken()
        api.setAuthToken(token)
        setCurrentUser(fbUser)

        const profile = await refreshProfile()
        return { success: true, user: profile }
      } catch (err) {
        setAuthError(err.message)
        throw err
      }
    } else {
      // Mock mode login
      const cleanEmail = email.trim().toLowerCase()
      const isSuperadmin = cleanEmail === 'mausamsingh488@gmail.com'
      const role = isSuperadmin
        ? 'superadmin'
        : cleanEmail.includes('recruiter')
          ? 'recruiter'
          : cleanEmail.includes('admin')
            ? 'admin'
            : 'user'
      const uid = 'usr_' + (isSuperadmin ? 'superadmin' : (role === 'user' ? 'mock' : `mock_${role}`))
      const mockToken = `mock-token:${uid}:${cleanEmail}:${role}`
      api.setAuthToken(mockToken)

      let profile = null
      try {
        const res = await api.getMe()
        if (res?.user) profile = res.user
      } catch {}

      if (!profile) {
        const reg = await api.registerProfile({
          uid,
          email: cleanEmail,
          name: cleanEmail.split('@')[0],
          role: role === 'superadmin' ? 'user' : role
        })
        profile = reg.user
      }

      localStorage.setItem('7ca_mock_auth', JSON.stringify(profile))
      setCurrentUser({
        uid: profile.uid,
        email: profile.email,
        displayName: profile.name,
        emailVerified: true
      })
      setUserProfile(profile)
      return { success: true, user: profile }
    }
  }

  // 3. Google Sign-In
  const loginWithGoogle = async (intendedRole = 'user', companyName = '') => {
    setAuthError(null)

    if (isFirebaseConfigured && auth && googleProvider) {
      try {
        const result = await signInWithPopup(auth, googleProvider)
        const fbUser = result.user
        const token = await fbUser.getIdToken()
        api.setAuthToken(token)
        setCurrentUser(fbUser)

        let profile = await refreshProfile()
        if (!profile) {
          const reg = await api.registerProfile({
            uid: fbUser.uid,
            email: fbUser.email,
            name: fbUser.displayName || fbUser.email.split('@')[0],
            role: intendedRole,
            companyName: (intendedRole === 'recruiter' || intendedRole === 'admin') ? companyName : undefined,
            photoURL: fbUser.photoURL
          })
          profile = reg.user
        }
        setUserProfile(profile)
        return { success: true, user: profile }
      } catch (err) {
        setAuthError(err.message)
        throw err
      }
    } else {
      // In dev fallback mode: mock Google sign-in
      return login({ email: 'mausamsingh488@gmail.com', password: 'password123' })
    }
  }

  // 4. Logout
  const logout = async () => {
    if (isFirebaseConfigured && auth) {
      try {
        await signOut(auth)
      } catch (err) {
        console.error('Logout error:', err)
      }
    }
    if (isLocalDevAutoSessionActive()) {
      localStorage.setItem(DEV_SIGNED_OUT_KEY, '1')
    }
    api.setAuthToken(null)
    localStorage.removeItem('7ca_mock_auth')
    setCurrentUser(null)
    setUserProfile(null)
  }

  // 5. Send Password Reset Email
  const resetPassword = async (email) => {
    if (isFirebaseConfigured && auth) {
      return sendPasswordResetEmail(auth, email)
    }
    // Dev fallback: Simulate success
    return Promise.resolve()
  }

  // 6. Change Password (requires re-authentication)
  const changePassword = async (currentPassword, newPassword) => {
    if (isFirebaseConfigured && auth && auth.currentUser) {
      const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword)
      await reauthenticateWithCredential(auth.currentUser, cred)
      return updatePassword(auth.currentUser, newPassword)
    }
    return Promise.resolve()
  }

  // 7. Resend Verification Email
  const resendVerificationEmail = async () => {
    if (isFirebaseConfigured && auth && auth.currentUser) {
      return sendEmailVerification(auth.currentUser)
    }
    return Promise.resolve()
  }

  const currentRole = userProfile?.role || 'user'
  const currentStatus = userProfile?.status || 'approved'
  const currentRecruiterStatus = userProfile?.recruiterStatus || 'none'
  const isSuperAdmin = currentRole === 'superadmin' || currentRole === 'super_admin'
  const isAdmin = currentRole === 'admin' || isSuperAdmin
  const isRecruiterRole = currentRole === 'recruiter' || isAdmin

  const value = {
    currentUser,
    userProfile,
    role: currentRole,
    status: currentStatus,
    recruiterStatus: currentRecruiterStatus,
    isSuperAdmin,
    isAdmin,
    isRecruiter: isRecruiterRole,
    isApprovedAdmin: isSuperAdmin || (currentRole === 'admin' && currentStatus === 'approved'),
    isApprovedRecruiter: isSuperAdmin || (isRecruiterRole && (currentStatus === 'approved' || currentRecruiterStatus === 'approved')),
    loading,
    authError,
    signup,
    login,
    loginWithGoogle,
    logout,
    resetPassword,
    changePassword,
    resendVerificationEmail,
    refreshProfile
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
