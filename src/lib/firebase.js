import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'

// 같은 프로젝트(seonyoo-system)의 별도 데이터베이스 'live'. 로그인은 스마트교무실과 같은 Google 계정
const authDomain = typeof window !== 'undefined' && window.location.hostname.endsWith('.web.app')
  ? window.location.hostname
  : import.meta.env.VITE_FIREBASE_AUTH_DOMAIN

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
})

export const auth = getAuth(app)
export const db = getFirestore(app, 'live')
// School Live 전용 Functions(codebase live) — 서울 리전
export const functions = getFunctions(app, 'asia-northeast3')
