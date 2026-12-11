import { useEffect, useState } from 'react'
import {
  addDoc, collection, deleteDoc, doc, increment, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore'
import { db } from './firebase'

const ms = (t) => (t?.toMillis ? t.toMillis() : 0)
export const byNew = (a, b) => ms(b.createdAt) - ms(a.createdAt)
export const byLikes = (a, b) => (b.likeCount || 0) - (a.likeCount || 0) || byNew(a, b)

function useSnap(make, deps) {
  const [state, setState] = useState({ data: undefined, error: null })
  useEffect(() => {
    const target = make()
    if (!target) { setState({ data: undefined, error: null }); return undefined }
    return onSnapshot(target, (s) => setState({ data: s.docs ? s.docs.map((d) => ({ id: d.id, ...d.data() })) : (s.exists() ? { id: s.id, ...s.data() } : null), error: null }),
      (e) => setState({ data: null, error: e }))
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  return state
}

export const useSession = (sid, enabled = true) => useSnap(() => (enabled && sid ? doc(db, 'sessions', sid) : null), [sid, enabled])

export function useMySessions(email, isAdmin) {
  return useSnap(() => {
    if (!email) return null
    const col = collection(db, 'sessions')
    return isAdmin ? col : query(col, where('hostEmails', 'array-contains', email))
  }, [email, isAdmin])
}

/** mode: 'staff' 전부 / 'public' 승인된 공개 / 'mine' 내 질문 */
export function useQuestions(sid, mode, uid) {
  return useSnap(() => {
    if (!sid || !mode) return null
    const col = collection(db, 'sessions', sid, 'questions')
    if (mode === 'staff') return col
    if (mode === 'public') return query(col, where('visibility', '==', 'public'), where('approved', '==', true), where('hidden', '==', false))
    return uid ? query(col, where('authorUid', '==', uid)) : null
  }, [sid, mode, uid])
}

export const useMyAuthor = (sid, uid) => useSnap(() => (sid && uid ? doc(db, 'sessions', sid, 'authors', uid) : null), [sid, uid])
export const useAuthors = (sid, enabled) => useSnap(() => (enabled && sid ? collection(db, 'sessions', sid, 'authors') : null), [sid, enabled])
export const useMyLikes = (sid, uid) => useSnap(() => (sid && uid ? query(collection(db, 'sessions', sid, 'likes'), where('uid', '==', uid)) : null), [sid, uid])

export async function createSession({ title, owner, ownerName, domains }) {
  const ref = await addDoc(collection(db, 'sessions'), {
    title, youtubeUrl: '', owner, hostEmails: [owner], hostRoles: { [owner]: '담당자' }, hostNames: ownerName ? { [owner]: ownerName } : {},
    domains, open: true, approval: true, nowAnswering: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  })
  return ref.id
}
export const updateSession = (sid, patch) => updateDoc(doc(db, 'sessions', sid), { ...patch, updatedAt: serverTimestamp() })
export const deleteSession = (sid) => deleteDoc(doc(db, 'sessions', sid))
export const saveAdmins = (admins) => setDoc(doc(db, 'config/app'), { admins })

/** 도배 방지: 질문 간격(초)·기본 최대 개수 — firestore.rules와 같게 */
export const ASK_GAP_SEC = 30
export const DEFAULT_MAX_QUESTIONS = 5

// 작성자 정보는 합쳐 쓴다(질문 수 asked·lastAskAt은 건드리지 않게)
export const saveAuthor = (sid, uid, a) => setDoc(doc(db, 'sessions', sid, 'authors', uid), a, { merge: true })
/** 질문 + 작성자 질문 수 +1을 한 번에(규칙이 같이 확인한다) */
export async function askQuestion(sid, { text, visibility, uid, grade, approval, author }) {
  const b = writeBatch(db)
  b.set(doc(collection(db, 'sessions', sid, 'questions')), {
    text, visibility, approved: visibility === 'public' && !approval, hidden: false, answered: false, authorUid: uid, grade, likeCount: 0, replies: [], createdAt: serverTimestamp(),
  })
  b.set(doc(db, 'sessions', sid, 'authors', uid), { ...author, asked: increment(1), lastAskAt: serverTimestamp() }, { merge: true })
  await b.commit()
}
export const updateQuestion = (sid, qid, patch) => updateDoc(doc(db, 'sessions', sid, 'questions', qid), patch)
/** 여러 질문을 한 번에 승인(공개) — 일괄 쓰기는 400개씩 */
export async function approveMany(sid, qids) {
  for (let i = 0; i < qids.length; i += 400) {
    const b = writeBatch(db)
    qids.slice(i, i + 400).forEach((id) => b.update(doc(db, 'sessions', sid, 'questions', id), { approved: true, hidden: false }))
    await b.commit()
  }
}
export const deleteQuestion = (sid, qid) => deleteDoc(doc(db, 'sessions', sid, 'questions', qid))

export async function toggleLike(sid, q, uid, liked) {
  const b = writeBatch(db)
  const likeRef = doc(db, 'sessions', sid, 'likes', `${uid}_${q.id}`)
  if (liked) b.delete(likeRef)
  else b.set(likeRef, { uid, qid: q.id })
  b.update(doc(db, 'sessions', sid, 'questions', q.id), { likeCount: (q.likeCount || 0) + (liked ? -1 : 1) })
  await b.commit()
}
