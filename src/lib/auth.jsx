import { createContext, useContext, useEffect, useState } from 'react'
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut as fbSignOut, getRedirectResult } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from './firebase'
import { SUPER_ADMINS, studentOf } from './identity'

const Ctx = createContext(null)
const provider = new GoogleAuthProvider()
provider.setCustomParameters({ prompt: 'select_account' })

export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined) // undefined = 확인 중
  const [admins, setAdmins] = useState([])
  const [error, setError] = useState(null)

  useEffect(() => {
    getRedirectResult(auth).catch((e) => setError(e.message))
    return onAuthStateChanged(auth, (u) => setUser(u || null))
  }, [])
  useEffect(() => {
    if (!user) { setAdmins([]); return undefined }
    return onSnapshot(doc(db, 'config/app'), (s) => setAdmins(s.data()?.admins || []), () => setAdmins([]))
  }, [user])

  const email = user?.email?.toLowerCase() || ''
  const signIn = async () => {
    setError(null)
    try {
      await signInWithPopup(auth, provider)
    } catch (e) {
      // 휴대폰에서 팝업이 막히면 페이지 이동 방식으로
      if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/cancelled-popup-request'].includes(e.code)) await signInWithRedirect(auth, provider)
      else if (e.code !== 'auth/popup-closed-by-user') setError(e.message)
    }
  }
  const value = {
    user, email, error, signIn, signOut: () => fbSignOut(auth),
    student: studentOf(email),
    isAdmin: !!email && (SUPER_ADMINS.includes(email) || admins.includes(email)),
    admins,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
