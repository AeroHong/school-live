// 음성 연결용 ICE 서버 — Functions(schoolLiveTurn)에서 Cloudflare TURN 임시 자격 증명을 받아 둔다.
// 받으면 학교 밖·방화벽 뒤에서도 중계(TURN)로 연결된다. 못 받으면 Google STUN만으로(교내망은 대부분 이걸로 된다).
import { httpsCallable } from 'firebase/functions'
import { functions } from './firebase'

export const STUN_ONLY = [{ urls: 'stun:stun.l.google.com:19302' }]
const cache = new Map() // sid → { at, ttl, promise }

/** 세션 sid의 ICE 서버 목록 — 같은 화면에서는 한 번 받아 유효 시간의 절반까지 다시 쓴다. 실패해도 늘 배열을 준다 */
export function loadIceServers(sid) {
  const hit = cache.get(sid)
  if (hit && Date.now() - hit.at < (hit.ttl * 1000) / 2) return hit.promise
  const entry = { at: Date.now(), ttl: 600, promise: null }
  entry.promise = httpsCallable(functions, 'schoolLiveTurn', { timeout: 10000 })({ sid })
    .then(({ data }) => {
      entry.ttl = data?.ttl || 600
      const list = (data?.iceServers || []).filter((s) => s?.urls)
      return list.length ? [...list, ...STUN_ONLY] : STUN_ONLY
    })
    .catch((e) => {
      console.warn('[School Live] TURN 정보를 받지 못해 STUN만으로 연결합니다:', e?.message || e)
      cache.delete(sid) // 다음 연결 때 다시 시도
      return STUN_ONLY
    })
  cache.set(sid, entry)
  return entry.promise
}

/** 이 목록에 중계(TURN) 서버가 들어 있나 */
export const hasTurn = (servers) => servers.some((s) => [].concat(s.urls).some((u) => /^turns?:/.test(u)))
