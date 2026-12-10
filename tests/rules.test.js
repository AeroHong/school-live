// School Live 규칙 테스트 — npm run test:rules (Firestore 에뮬레이터)
import { test, before, after, beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing'
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, writeBatch, serverTimestamp, increment, Timestamp } from 'firebase/firestore'

let env
const D = 'school.hs.kr'
const users = {
  admin: { uid: 'admin', email: 'hckgood@gmail.com' },
  host: { uid: 'host', email: `host@${D}` },
  teacher: { uid: 'teacher', email: `tv@${D}` },
  stu: { uid: 'stu', email: `202510307@${D}` }, // 1학년 03반 07번
  stu2: { uid: 'stu2', email: `202420115@${D}` }, // 2학년
  outsider: { uid: 'out', email: '202510307@other.kr' },
}
const as = (u) => env.authenticatedContext(u.uid, { email: u.email, email_verified: true }).firestore()

const session = (over = {}) => ({
  title: '금요일 교육', youtubeUrl: '', owner: users.admin.email, hostEmails: [users.admin.email, users.host.email],
  hostRoles: { [users.host.email]: '발표자' }, hostNames: {}, domains: [D], open: true, approval: true, nowAnswering: null, createdAt: new Date(), ...over,
})
const question = (over = {}) => ({
  text: '질문', visibility: 'public', approved: false, hidden: false, answered: false, authorUid: 'stu', grade: 1, likeCount: 0, replies: [], createdAt: serverTimestamp(), ...over,
})
const seed = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()))
const me = (u) => ({ email: u.email, hakbeon: u.email.slice(4, 9), name: u.uid, grade: Number(u.email[4]) })
/** 질문 + 작성자 asked +1 (앱과 같은 일괄 쓰기) */
const ask = (u, id, q = {}) => {
  const db = as(u)
  const b = writeBatch(db)
  b.set(doc(db, `sessions/s1/questions/${id}`), question({ authorUid: u.uid, grade: Number(u.email[4]) || 1, ...q }))
  b.set(doc(db, `sessions/s1/authors/${u.uid}`), { ...(/^\d{9}@/.test(u.email) ? me(u) : {}), asked: increment(1), lastAskAt: serverTimestamp() }, { merge: true })
  return b.commit()
}

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-school-live', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } })
})
after(() => env.cleanup())
beforeEach(async () => {
  await env.clearFirestore()
  await seed((db) => setDoc(doc(db, 'sessions/s1'), session()))
})

test('세션: 관리자만 만들고, 학교 계정은 보고, 밖의 계정은 못 본다', async () => {
  await assertSucceeds(setDoc(doc(as(users.admin), 'sessions/s2'), session()))
  await assertFails(setDoc(doc(as(users.host), 'sessions/s3'), session({ owner: users.host.email, hostEmails: [users.host.email] })))
  await assertSucceeds(getDoc(doc(as(users.teacher), 'sessions/s1')))
  await assertSucceeds(getDoc(doc(as(users.stu), 'sessions/s1')))
  await assertFails(getDoc(doc(as(users.outsider), 'sessions/s1')))
})

test('세션: 발표자는 질문 받기·지금 답변 중만, 설정은 못 바꾼다', async () => {
  await assertSucceeds(updateDoc(doc(as(users.host), 'sessions/s1'), { open: false, nowAnswering: { qid: 'q', text: 't', grade: 1 }, screen: 'radio' }))
  await assertFails(updateDoc(doc(as(users.host), 'sessions/s1'), { screen: 'tv' }))
  await assertSucceeds(updateDoc(doc(as(users.host), 'sessions/s1'), { playback: { state: 'playing', at: 12.5, updatedAt: serverTimestamp() } }))
  await assertFails(updateDoc(doc(as(users.host), 'sessions/s1'), { playback: { state: 'rewind', at: 0 } }))
  await assertFails(updateDoc(doc(as(users.stu), 'sessions/s1'), { playback: { state: 'paused', at: 0 } }))
  await assertFails(updateDoc(doc(as(users.host), 'sessions/s1'), { title: '바꿈' }))
  await assertFails(updateDoc(doc(as(users.stu), 'sessions/s1'), { open: false }))
  await assertSucceeds(updateDoc(doc(as(users.admin), 'sessions/s1'), { title: '바꿈' }))
})

test('세션 목록: 내가 발표자인 세션만', async () => {
  await assertSucceeds(getDocs(query(collection(as(users.host), 'sessions'), where('hostEmails', 'array-contains', users.host.email))))
  await assertFails(getDocs(collection(as(users.host), 'sessions')))
  await assertSucceeds(getDocs(collection(as(users.admin), 'sessions')))
})

test('질문: 학생만, 학년이 맞아야, 승인 세션은 미승인으로, 질문 받기를 닫으면 못 쓴다', async () => {
  await assertSucceeds(ask(users.stu, 'q1'))
  await assertFails(ask(users.stu2, 'q3', { approved: true }))
  await assertFails(ask(users.stu2, 'q4', { grade: 1 }))
  await assertFails(ask(users.stu2, 'q5', { authorUid: 'stu' }))
  await assertFails(ask(users.teacher, 'q6'))
  await assertFails(ask(users.outsider, 'q7'))
  await assertSucceeds(ask(users.stu2, 'q2', { visibility: 'private' }))
  await seed((d) => updateDoc(doc(d, 'sessions/s1'), { open: false }))
  await assertFails(ask(users.stu, 'q8'))
})

test('도배 방지: 작성자 asked +1 없이는 못 쓰고, 30초 간격·세션 최대 개수', async () => {
  const db = as(users.stu)
  await assertFails(setDoc(doc(db, 'sessions/s1/questions/x'), question())) // 카운터 없이
  await seed((d) => setDoc(doc(d, 'sessions/s1/authors/stu'), { ...me(users.stu), asked: 1, lastAskAt: Timestamp.fromMillis(Date.now() - 10_000) }))
  await assertFails(ask(users.stu, 'a')) // 10초 전에 질문함
  await seed((d) => setDoc(doc(d, 'sessions/s1/authors/stu'), { ...me(users.stu), asked: 1, lastAskAt: Timestamp.fromMillis(Date.now() - 40_000) }))
  await assertSucceeds(ask(users.stu, 'b'))
  await seed((d) => setDoc(doc(d, 'sessions/s1/authors/stu'), { ...me(users.stu), asked: 5, lastAskAt: Timestamp.fromMillis(Date.now() - 60_000) }))
  await assertFails(ask(users.stu, 'c')) // 기본 5개
  await seed((d) => updateDoc(doc(d, 'sessions/s1'), { maxQuestions: 10 }))
  await assertSucceeds(ask(users.stu, 'd'))
  // 숫자를 되돌리지 못한다
  await assertFails(updateDoc(doc(db, 'sessions/s1/authors/stu'), { asked: 0 }))
  await assertSucceeds(updateDoc(doc(db, 'sessions/s1/authors/stu'), { name: '새 이름' }))
})

test('질문 읽기: 승인된 공개만 다른 사람에게, 비공개는 본인과 발표자만', async () => {
  await seed(async (d) => {
    await setDoc(doc(d, 'sessions/s1/questions/pub'), question({ approved: true }))
    await setDoc(doc(d, 'sessions/s1/questions/wait'), question())
    await setDoc(doc(d, 'sessions/s1/questions/priv'), question({ visibility: 'private' }))
  })
  const other = as(users.stu2)
  await assertSucceeds(getDoc(doc(other, 'sessions/s1/questions/pub')))
  await assertFails(getDoc(doc(other, 'sessions/s1/questions/wait')))
  await assertFails(getDoc(doc(other, 'sessions/s1/questions/priv')))
  await assertSucceeds(getDocs(query(collection(other, 'sessions/s1/questions'), where('visibility', '==', 'public'), where('approved', '==', true), where('hidden', '==', false))))
  await assertFails(getDocs(collection(other, 'sessions/s1/questions')))
  await assertSucceeds(getDocs(query(collection(as(users.stu), 'sessions/s1/questions'), where('authorUid', '==', 'stu'))))
  await assertSucceeds(getDocs(collection(as(users.host), 'sessions/s1/questions')))
  await assertSucceeds(getDoc(doc(as(users.teacher), 'sessions/s1/questions/pub'))) // 교실 TV
})

test('작성자 정보: 학번이 이메일과 맞아야, 다른 학생은 못 본다', async () => {
  const me = { email: users.stu.email, hakbeon: '10307', name: '가', grade: 1 }
  await assertSucceeds(setDoc(doc(as(users.stu), 'sessions/s1/authors/stu'), me))
  await assertFails(setDoc(doc(as(users.stu), 'sessions/s1/authors/stu'), { ...me, hakbeon: '10308' }))
  await assertFails(setDoc(doc(as(users.stu), 'sessions/s1/authors/stu'), { ...me, grade: 2 }))
  await seed((d) => setDoc(doc(d, 'sessions/s1/authors/stu'), me))
  await assertFails(getDoc(doc(as(users.stu2), 'sessions/s1/authors/stu')))
  await assertSucceeds(getDocs(collection(as(users.host), 'sessions/s1/authors')))
})

test('발표자: 승인·답글, 학생은 질문 내용·승인을 못 바꾼다', async () => {
  await seed((d) => setDoc(doc(d, 'sessions/s1/questions/q'), question()))
  await assertSucceeds(updateDoc(doc(as(users.host), 'sessions/s1/questions/q'), { approved: true, replies: [{ text: '답', by: 'host', role: '발표자' }] }))
  await assertFails(updateDoc(doc(as(users.host), 'sessions/s1/questions/q'), { text: '바꿈' }))
  await assertFails(updateDoc(doc(as(users.stu), 'sessions/s1/questions/q'), { approved: true }))
})

test('나도 궁금해요: likes 문서와 함께 +1/-1만, 두 번은 안 된다', async () => {
  await seed((d) => setDoc(doc(d, 'sessions/s1/questions/q'), question({ approved: true, authorUid: 'stu' })))
  const db = as(users.stu2)
  const like = () => { const b = writeBatch(db); b.set(doc(db, 'sessions/s1/likes/stu2_q'), { uid: 'stu2', qid: 'q' }); b.update(doc(db, 'sessions/s1/questions/q'), { likeCount: 1 }); return b.commit() }
  await assertSucceeds(like())
  const again = writeBatch(db); again.set(doc(db, 'sessions/s1/likes/stu2_q'), { uid: 'stu2', qid: 'q' }); again.update(doc(db, 'sessions/s1/questions/q'), { likeCount: 2 })
  await assertFails(again.commit())
  await assertFails(updateDoc(doc(db, 'sessions/s1/questions/q'), { likeCount: 5 }))
  const un = writeBatch(db); un.delete(doc(db, 'sessions/s1/likes/stu2_q')); un.update(doc(db, 'sessions/s1/questions/q'), { likeCount: 0 })
  await assertSucceeds(un.commit())
})

test('음성 연결 시험(test): 교사 계정만 읽고 쓰고, 보내기는 발표자·담당자', async () => {
  await assertSucceeds(setDoc(doc(as(users.teacher), 'sessions/s1/rtc/test'), { want: 'w1', wantAt: 1 }))
  await assertSucceeds(setDoc(doc(as(users.host), 'sessions/s1/rtc/test'), { offer: 'v=0', offerId: 'o1', forWant: 'w1', offerAt: 1, offerBy: users.host.email, answer: null, forOffer: null }, { merge: true }))
  await assertFails(setDoc(doc(as(users.teacher), 'sessions/s1/rtc/test'), { offer: 'v=1', offerId: 'o2' }, { merge: true }))
  await assertSucceeds(updateDoc(doc(as(users.teacher), 'sessions/s1/rtc/test'), { answer: 'v=0', forOffer: 'o1', answerAt: 2, answerBy: users.teacher.email }))
  await assertSucceeds(getDoc(doc(as(users.teacher), 'sessions/s1/rtc/test')))
  await assertFails(getDoc(doc(as(users.stu), 'sessions/s1/rtc/test')))
  await assertFails(setDoc(doc(as(users.stu), 'sessions/s1/rtc/x'), { offer: 'v=0' }))
  await assertFails(setDoc(doc(as(users.outsider), 'sessions/s1/rtc/x'), { offer: 'v=0' }))
})

test('음성 송출: 음성 담당(없으면 만든 사람)만 보내고, 시청 선생님은 자기 문서로 받는다', async () => {
  const offer = (by) => ({ offer: 'v=0', offerId: 'o1', forWant: 'w1', offerAt: 1, offerBy: by, answer: null, forOffer: null })
  // voiceEmail이 없으면 만든 사람(admin)이 음성 담당 — 다른 발표자는 못 보낸다
  await assertSucceeds(setDoc(doc(as(users.admin), 'sessions/s1/rtc/_sender'), { epoch: 'e1', by: users.admin.email, at: 1 }))
  await assertFails(setDoc(doc(as(users.host), 'sessions/s1/rtc/_sender'), { epoch: 'e2', by: users.host.email, at: 2 }))
  await assertFails(setDoc(doc(as(users.host), 'sessions/s1/rtc/main'), offer(users.host.email), { merge: true }))
  // 음성 담당을 발표자로 바꾸면 발표자만
  await assertSucceeds(updateDoc(doc(as(users.admin), 'sessions/s1'), { voiceEmail: users.host.email }))
  await assertSucceeds(setDoc(doc(as(users.host), 'sessions/s1/rtc/_sender'), { epoch: 'e3', by: users.host.email, at: 3 }))
  await assertFails(setDoc(doc(as(users.host), 'sessions/s1/rtc/_sender'), { epoch: 'e4', by: users.admin.email, at: 4 }))
  await assertFails(setDoc(doc(as(users.admin), 'sessions/s1/rtc/main'), offer(users.admin.email), { merge: true }))
  // 방송실PC(교사 계정)가 main에 요청 → 음성 담당이 답
  await assertSucceeds(setDoc(doc(as(users.teacher), 'sessions/s1/rtc/main'), { want: 'w1', wantAt: 1, forEpoch: 'e3' }, { merge: true }))
  await assertSucceeds(setDoc(doc(as(users.host), 'sessions/s1/rtc/main'), offer(users.host.email), { merge: true }))
  await assertSucceeds(updateDoc(doc(as(users.teacher), 'sessions/s1/rtc/main'), { answer: 'v=0', forOffer: 'o1', answerAt: 2, answerBy: users.teacher.email }))
  // 시청 선생님: 자기 uid 문서만 쓰고 읽고 지운다. 음성 담당은 모든 문서를 본다
  await assertSucceeds(setDoc(doc(as(users.teacher), 'sessions/s1/rtc/teacher'), { want: 'w9', wantAt: 1, forEpoch: 'e3' }))
  await assertFails(setDoc(doc(as(users.teacher), 'sessions/s1/rtc/someone'), { want: 'w9', wantAt: 1, forEpoch: 'e3' }))
  await assertFails(getDoc(doc(as(users.teacher), 'sessions/s1/rtc/someone')))
  await assertSucceeds(getDoc(doc(as(users.teacher), 'sessions/s1/rtc/_sender')))
  await assertSucceeds(getDocs(collection(as(users.host), 'sessions/s1/rtc')))
  await assertFails(getDocs(collection(as(users.teacher), 'sessions/s1/rtc')))
  await assertSucceeds(setDoc(doc(as(users.host), 'sessions/s1/rtc/teacher'), offer(users.host.email), { merge: true }))
  await assertFails(setDoc(doc(as(users.teacher), 'sessions/s1/rtc/teacher'), { offer: 'v=1', offerId: 'x' }, { merge: true }))
  await assertSucceeds(deleteDoc(doc(as(users.teacher), 'sessions/s1/rtc/teacher')))
  // 학생은 시청 화면을 열어도 음성은 못 받는다
  await assertFails(setDoc(doc(as(users.stu), 'sessions/s1/rtc/stu'), { want: 'w1', wantAt: 1, forEpoch: 'e3' }))
  await assertFails(getDoc(doc(as(users.stu), 'sessions/s1/rtc/_sender')))
})

test('음성 담당 지정: 세션 관리자만, 발표자·담당자 중에서만', async () => {
  await assertFails(updateDoc(doc(as(users.host), 'sessions/s1'), { voiceEmail: users.host.email }))
  await assertFails(updateDoc(doc(as(users.admin), 'sessions/s1'), { voiceEmail: users.teacher.email }))
  await assertSucceeds(updateDoc(doc(as(users.admin), 'sessions/s1'), { voiceEmail: users.host.email }))
})

test('삭제: 학생은 답변 전 자기 질문만', async () => {
  await seed(async (d) => {
    await setDoc(doc(d, 'sessions/s1/questions/a'), question())
    await setDoc(doc(d, 'sessions/s1/questions/b'), question({ replies: [{ text: '답' }] }))
  })
  await assertFails(deleteDoc(doc(as(users.stu2), 'sessions/s1/questions/a')))
  await assertFails(deleteDoc(doc(as(users.stu), 'sessions/s1/questions/b')))
  await assertSucceeds(deleteDoc(doc(as(users.stu), 'sessions/s1/questions/a')))
})
