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

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null)
  const [userProfile, setUserProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)

  const refreshProfile = async () => {
    try {
      const res = await api.getMe()
      if (res && res.user) {
        setUserProfile(res.user)
        return res.user
      }
    } catch (err) {
      console.warn('Could not fetch recruiter profile:', err.message)
    }
    return null
  }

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
            let profile = await refreshProfile()
            if (!profile) {
              const reg = await api.registerProfile({
                uid: fbUser.uid,
                email: fbUser.email,
                name: fbUser.displayName || fbUser.email.split('@')[0],
                role: 'recruiter',
                photoURL: fbUser.photoURL
              })
              if (reg && reg.user) setUserProfile(reg.user)
            }
          } catch (err) {
            console.error('Error during recruiter auth sync:', err)
          }
        } else {
          api.setAuthToken(null)
          setCurrentUser(null)
          setUserProfile(null)
        }
        setLoading(false)
      })
    } else {
      const cached = localStorage.getItem('7ca_mock_auth')
      if (cached) {
        try {
          const parsed = JSON.parse(cached)
          const mockToken = `mock-token:${parsed.uid}:${parsed.email}:${parsed.role || 'recruiter'}`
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
      }
      setLoading(false)
    }

    return () => unsubscribe()
  }, [])

  const signup = async ({ email, password, name, role = 'recruiter', companyName = '' }) => {
    setAuthError(null)

    if (isFirebaseConfigured && auth) {
      const cred = await createUserWithEmailAndPassword(auth, email, password)
      const fbUser = cred.user
      try {
        await sendEmailVerification(fbUser)
      } catch {}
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
    }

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
      role: assignedRole === 'superadmin' ? 'user' : assignedRole,
      companyName: (role === 'recruiter' || role === 'admin') ? companyName : undefined
    })
    const finalUser = regRes.user || {
      uid,
      email: cleanEmail,
      name,
      role: assignedRole,
      status: assignedStatus,
      recruiterStatus: (role === 'recruiter' || role === 'admin') ? 'pending' : 'none',
      companyName: companyName || null,
      emailVerified: true
    }
    localStorage.setItem('7ca_mock_auth', JSON.stringify(finalUser))
    setCurrentUser({ uid, email: cleanEmail, displayName: name, emailVerified: true })
    setUserProfile(finalUser)
    return { success: true, user: finalUser }
  }

  const login = async ({ email, password }) => {
    setAuthError(null)
    if (isFirebaseConfigured && auth) {
      const cred = await signInWithEmailAndPassword(auth, email, password)
      const fbUser = cred.user
      const token = await fbUser.getIdToken()
      api.setAuthToken(token)
      setCurrentUser(fbUser)
      const profile = await refreshProfile()
      return { success: true, user: profile }
    }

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
    setCurrentUser({ uid: profile.uid, email: profile.email, displayName: profile.name, emailVerified: true })
    setUserProfile(profile)
    return { success: true, user: profile }
  }

  const loginWithGoogle = async (intendedRole = 'recruiter', companyName = '') => {
    setAuthError(null)
    if (isFirebaseConfigured && auth && googleProvider) {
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
    }
    return login({ email: 'mausamsingh488@gmail.com', password: 'password123' })
  }

  const logout = async () => {
    if (isFirebaseConfigured && auth) {
      try { await signOut(auth) } catch {}
    }
    api.setAuthToken(null)
    localStorage.removeItem('7ca_mock_auth')
    setCurrentUser(null)
    setUserProfile(null)
  }

  const resetPassword = async (email) => {
    if (isFirebaseConfigured && auth) return sendPasswordResetEmail(auth, email)
    return Promise.resolve()
  }

  const changePassword = async (currentPassword, newPassword) => {
    if (isFirebaseConfigured && auth && auth.currentUser) {
      const cred = EmailAuthProvider.credential(auth.currentUser.email, currentPassword)
      await reauthenticateWithCredential(auth.currentUser, cred)
      return updatePassword(auth.currentUser, newPassword)
    }
    return Promise.resolve()
  }

  const resendVerificationEmail = async () => {
    if (isFirebaseConfigured && auth && auth.currentUser) return sendEmailVerification(auth.currentUser)
    return Promise.resolve()
  }

  const currentRole = userProfile?.role || 'user'
  const currentStatus = userProfile?.status || 'approved'
  const currentRecruiterStatus = userProfile?.recruiterStatus || 'none'
  const isSuperAdmin = currentRole === 'superadmin' || currentRole === 'super_admin'
  const isAdmin = currentRole === 'admin' || isSuperAdmin
  const isRecruiter = currentRole === 'recruiter' || isAdmin

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        userProfile,
        role: currentRole,
        status: currentStatus,
        recruiterStatus: currentRecruiterStatus,
        isSuperAdmin,
        isAdmin,
        isRecruiter,
        isApprovedAdmin: isSuperAdmin || (currentRole === 'admin' && currentStatus === 'approved'),
        isApprovedRecruiter: isSuperAdmin || (isRecruiter && (currentStatus === 'approved' || currentRecruiterStatus === 'approved')),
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
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
