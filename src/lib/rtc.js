// 음성 연결(WebRTC) — 메인 PC(보내기) → 방송실PC(받기).
// 연결 정보(SDP)는 live 데이터베이스 sessions/{sid}/rtc/{docId}로 주고받는다(서버 없음).
// 후보 주소를 다 모은 뒤 한 번에 보낸다(non-trickle) — 문서 하나로 끝나고, 같은 망이면 1~3초면 모인다.
import { doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore'
import { db } from './firebase'

export const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }]

function waitIce(pc, ms = 4000) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise((resolve) => {
    const t = setTimeout(done, ms)
    function done() { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', check); resolve() }
    function check() { if (pc.iceGatheringState === 'complete') done() }
    pc.addEventListener('icegatheringstatechange', check)
  })
}

const rtcRef = (sid, docId) => doc(db, 'sessions', sid, 'rtc', docId)

/** 보내기(메인 PC) — stream의 소리를 보낸다. 받는 쪽이 답하면 연결된다 */
export async function startSender({ sid, docId, stream, email, maxBitrate = 128000, onState }) {
  const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
  stream.getAudioTracks().forEach((t) => pc.addTrack(t, stream))
  pc.addEventListener('connectionstatechange', () => onState?.(pc.connectionState))
  const offer = await pc.createOffer()
  // Opus: 스테레오·대역폭 — 목소리·음악 모두 깨끗하게
  offer.sdp = offer.sdp.replace(/a=fmtp:(\d+) (.*useinbandfec=1.*)/, (m, pt, rest) => `a=fmtp:${pt} ${rest};stereo=1;sprop-stereo=1;maxaveragebitrate=${maxBitrate}`)
  await pc.setLocalDescription(offer)
  await waitIce(pc)
  const offerAt = Date.now()
  await setDoc(rtcRef(sid, docId), { offer: pc.localDescription.sdp, offerAt, offerBy: email, answer: null, answerAt: 0 })
  try {
    const sender = pc.getSenders()[0]
    const p = sender.getParameters()
    p.encodings = [{ ...(p.encodings?.[0] || {}), maxBitrate }]
    await sender.setParameters(p)
  } catch { /* 브라우저가 지원하지 않으면 기본값 */ }
  const unsub = onSnapshot(rtcRef(sid, docId), async (s) => {
    const d = s.data()
    if (d?.answer && d.answerAt >= offerAt && pc.signalingState === 'have-local-offer') {
      try { await pc.setRemoteDescription({ type: 'answer', sdp: d.answer }) } catch (e) { onState?.(`error: ${e.message}`) }
    }
  })
  return { pc, stop: () => { unsub(); pc.close() } }
}

/** 받기(방송실PC) — 새 연결 요청이 오면 답하고, 들어온 소리를 onTrack으로 */
export function startReceiver({ sid, docId, email, onTrack, onState, onPc }) {
  let pc = null
  let handled = 0
  const unsub = onSnapshot(rtcRef(sid, docId), async (s) => {
    const d = s.data()
    if (!d?.offer || !d.offerAt || d.offerAt <= handled) return
    handled = d.offerAt
    pc?.close()
    pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
    onPc?.(pc)
    pc.addEventListener('connectionstatechange', () => onState?.(pc.connectionState))
    pc.addEventListener('track', (e) => onTrack?.(e.streams[0] || new MediaStream([e.track])))
    try {
      await pc.setRemoteDescription({ type: 'offer', sdp: d.offer })
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      await waitIce(pc)
      await updateDoc(rtcRef(sid, docId), { answer: pc.localDescription.sdp, answerAt: Date.now(), answerBy: email })
      onState?.('answered')
    } catch (e) { onState?.(`error: ${e.message}`) }
  })
  return { stop: () => { unsub(); pc?.close() } }
}

/** 연결 상태 요약 — 연결 방식(같은 망 직접/외부 주소/중계), 왕복 시간, 지터, 손실, 받는 쪽 버퍼 지연, 보내는 속도 */
export async function rtcStats(pc, prev) {
  if (!pc) return null
  const stats = await pc.getStats()
  const by = new Map()
  stats.forEach((r) => by.set(r.id, r))
  let pair = null
  stats.forEach((r) => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = by.get(r.selectedCandidatePairId) })
  if (!pair) stats.forEach((r) => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r })
  const local = pair && by.get(pair.localCandidateId)
  const remote = pair && by.get(pair.remoteCandidateId)
  const out = { at: Date.now() }
  if (pair) {
    out.rttMs = pair.currentRoundTripTime != null ? Math.round(pair.currentRoundTripTime * 1000) : null
    out.localType = local?.candidateType
    out.remoteType = remote?.candidateType
    out.protocol = local?.protocol
  }
  stats.forEach((r) => {
    if (r.type === 'inbound-rtp' && r.kind === 'audio') {
      out.jitterMs = r.jitter != null ? Math.round(r.jitter * 1000) : null
      out.lost = r.packetsLost
      out.received = r.packetsReceived
      if (r.jitterBufferEmittedCount) out.bufferMs = Math.round((r.jitterBufferDelay / r.jitterBufferEmittedCount) * 1000)
      out.bytes = r.bytesReceived
    }
    if (r.type === 'outbound-rtp' && r.kind === 'audio') out.bytes = r.bytesSent
  })
  if (prev?.bytes != null && out.bytes != null) out.kbps = Math.round(((out.bytes - prev.bytes) * 8) / Math.max(1, out.at - prev.at))
  return out
}

/** 연결 방식 이름 */
export const pathLabel = (s) => {
  if (!s?.localType) return '—'
  if (s.localType === 'relay' || s.remoteType === 'relay') return '중계 서버 경유'
  if (s.localType === 'host' && s.remoteType === 'host') return '같은 망 직접 연결'
  return '외부 주소로 직접 연결'
}
