// School Live 전용 Functions(codebase: live) — 스마트교무실 Functions와 따로 배포한다: firebase deploy --only functions:live
//
// schoolLiveTurn: 음성 연결(WebRTC)이 학교 밖·방화벽 뒤에서도 되도록 Cloudflare TURN 임시 자격 증명을 준다.
//  · TURN 비밀번호를 웹 코드에 넣으면 누구나 가져다 쓸 수 있으므로, 이 세션을 볼 수 있는 교사 계정에게만 몇 시간짜리를 발급한다
//  · 누가 받을 수 있나 — firestore.rules의 rtc 문서와 같게: 학생이 아닌 계정 + (세션 도메인 / 발표자·담당자 / 만든 사람 / 관리자)
//  · Cloudflare 키는 Secret Manager: CF_TURN_KEY_ID, CF_TURN_API_TOKEN
//
// schoolLiveTeachers: 세션 설정에서 발표자·담당자를 이름으로 찾도록, 부른 사람과 같은 학교 교직원 목록(이름·이메일)을 준다.
//  · 교직원 정보는 스마트교무실(같은 프로젝트의 기본 데이터베이스) users — 이 앱은 읽기만 한다
//  · 그 세션의 설정 권한이 있는 사람(만든 사람·관리자)만
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { defineSecret } from 'firebase-functions/params'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { logger } from 'firebase-functions'

initializeApp()
const db = getFirestore('live')
const officeDb = getFirestore() // 스마트교무실(기본 데이터베이스) — 읽기만

const CF_TURN_KEY_ID = defineSecret('CF_TURN_KEY_ID')
const CF_TURN_API_TOKEN = defineSecret('CF_TURN_API_TOKEN')

const SUPER = ['hckgood@gmail.com', 'hckgood@seonyoo.hs.kr'] // firestore.rules의 isSuper와 같게
const TTL_SEC = 4 * 60 * 60 // 4시간 — 한 번의 방송이 넉넉히 들어가게
const isStudentEmail = (email) => /^[0-9]{9}@/.test(email)
// 스마트교무실 functions/userClaims.js의 STAFF_ROLES와 같게
const STAFF_ROLES = ['teacher', 'admin', 'school_admin', 'principal', 'headmaster']

async function isLiveAdmin(email) {
  if (SUPER.includes(email)) return true
  const cfg = await db.doc('config/app').get()
  return (cfg.data()?.admins || []).includes(email)
}

/** 로그인·세션 ID 확인 — 통과하면 { email, sid } */
function checkCaller(req) {
  const token = req.auth?.token
  const email = String(token?.email || '').toLowerCase()
  if (!req.auth || !email || token.email_verified !== true) throw new HttpsError('unauthenticated', '로그인이 필요합니다.')
  const sid = String(req.data?.sid || '')
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(sid)) throw new HttpsError('invalid-argument', '세션이 올바르지 않습니다.')
  return { email, sid }
}

async function canListen(email, sid) {
  const snap = await db.doc(`sessions/${sid}`).get()
  if (!snap.exists) return false
  const s = snap.data()
  const domain = email.split('@')[1] || ''
  if ((s.domains || []).includes(domain) || (s.hostEmails || []).includes(email) || s.owner === email || SUPER.includes(email)) return true
  return isLiveAdmin(email)
}

export const schoolLiveTurn = onCall(
  { region: 'asia-northeast3', secrets: [CF_TURN_KEY_ID, CF_TURN_API_TOKEN], maxInstances: 5, memory: '256MiB', timeoutSeconds: 15 },
  async (req) => {
    const { email, sid } = checkCaller(req)
    if (isStudentEmail(email)) throw new HttpsError('permission-denied', '교사 계정만 음성을 연결할 수 있습니다.')
    if (!(await canListen(email, sid))) throw new HttpsError('permission-denied', '이 세션을 볼 수 없는 계정입니다.')

    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${CF_TURN_KEY_ID.value().trim()}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${CF_TURN_API_TOKEN.value().trim()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL_SEC }),
    })
    if (!res.ok) {
      logger.error('Cloudflare TURN 발급 실패', { status: res.status, body: (await res.text()).slice(0, 300) })
      throw new HttpsError('unavailable', '중계 서버 정보를 받지 못했습니다.')
    }
    const { iceServers } = await res.json()
    logger.info('TURN 발급', { sid, uid: req.auth.uid })
    return { iceServers: [].concat(iceServers || []), ttl: TTL_SEC }
  },
)

export const schoolLiveTeachers = onCall(
  { region: 'asia-northeast3', maxInstances: 5, memory: '256MiB', timeoutSeconds: 20 },
  async (req) => {
    const { email, sid } = checkCaller(req)
    const sess = await db.doc(`sessions/${sid}`).get()
    if (!sess.exists) throw new HttpsError('not-found', '세션이 없습니다.')
    if (sess.data().owner !== email && !(await isLiveAdmin(email))) throw new HttpsError('permission-denied', '세션 설정 권한이 없습니다.')

    // 어느 학교인가 — 부른 사람의 스마트교무실 계정
    const me = await officeDb.doc(`users/${req.auth.uid}`).get()
    const schoolId = me.data()?.schoolId
    if (!schoolId || String(schoolId).startsWith('guest_')) {
      throw new HttpsError('failed-precondition', '스마트교무실에 학교가 등록된 계정이어야 선생님 목록을 불러올 수 있습니다.')
    }
    const snap = await officeDb.collection('users').where('schoolId', '==', schoolId).where('role', 'in', STAFF_ROLES).get()
    const teachers = snap.docs
      .map((d) => d.data())
      .filter((u) => u.email && !isStudentEmail(String(u.email).toLowerCase()))
      .map((u) => ({ name: String(u.name || '').trim(), email: String(u.email).toLowerCase(), staffType: u.staffType || '' }))
      .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, 'ko'))
    logger.info('교직원 목록', { sid, uid: req.auth.uid, count: teachers.length })
    return { teachers }
  },
)
