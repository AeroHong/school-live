// 음성 연결(WebRTC) — 메인 PC(보내기) → 방송실PC(받기).
// 연결 정보(SDP)는 live 데이터베이스 sessions/{sid}/rtc/{docId} 문서 하나로 주고받는다(서버 없음).
//
// 순서(어느 쪽이 먼저 켜져도 됨 — 두 PC 시계는 비교하지 않고 번호로 맞춘다):
//  1. 받는 쪽이 켜지면 새 번호 want를 쓴다(끊기면 다시 새 want).
//  2. 보내는 쪽은 처음 보는 want가 오면 그 want에 대한 offer(offerId)를 만든다.
//  3. 받는 쪽은 자기 want에 대한 새 offer만 받아 answer(forOffer = offerId)를 쓴다.
//  4. 보내는 쪽은 지금 offerId에 대한 answer만 받는다.
// 후보 주소를 다 모은 뒤 한 번에 보낸다(non-trickle).
import { doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore'
import { db } from './firebase'

export const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }]
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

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

/**
 * 보내기(메인 PC) — stream의 소리를 보낸다. 받는 쪽이 새로 켜지거나 다시 요청하면 새로 연결한다.
 * onState: 'waiting'(받는 쪽 없음) | 'connecting' | 'connected' | 'disconnected' | 'failed' | 'error: …'
 */
export function startSender({ sid, docId, stream, email, maxBitrate = 128000, onState, onPc }) {
  let pc = null
  let lastWant = null
  let offerId = null
  let dead = false
  onState?.('waiting')

  async function makeOffer(want) {
    pc?.close()
    const mine = new RTCPeerConnection({ iceServers: ICE_SERVERS })
    pc = mine
    onPc?.(mine)
    stream.getAudioTracks().forEach((t) => mine.addTrack(t, stream))
    mine.addEventListener('connectionstatechange', () => { if (pc === mine) onState?.(mine.connectionState) })
    onState?.('connecting')
    try {
      const offer = await mine.createOffer()
      // Opus: 스테레오·대역폭 — 목소리·음악 모두 깨끗하게
      offer.sdp = offer.sdp.replace(/a=fmtp:(\d+) (.*useinbandfec=1.*)/, (m, pt, rest) => `a=fmtp:${pt} ${rest};stereo=1;sprop-stereo=1;maxaveragebitrate=${maxBitrate}`)
      await mine.setLocalDescription(offer)
      await waitIce(mine)
      if (dead || pc !== mine) return
      offerId = rid()
      await setDoc(rtcRef(sid, docId), { offer: mine.localDescription.sdp, offerId, forWant: want, offerAt: Date.now(), offerBy: email, answer: null, forOffer: null }, { merge: true })
      try {
        const sender = mine.getSenders()[0]
        const p = sender.getParameters()
        p.encodings = [{ ...(p.encodings?.[0] || {}), maxBitrate }]
        await sender.setParameters(p)
      } catch { /* 브라우저가 지원하지 않으면 기본값 */ }
    } catch (e) { onState?.(`error: ${e.message}`) }
  }

  const unsub = onSnapshot(rtcRef(sid, docId), async (s) => {
    const d = s.data()
    if (!d || dead) return
    if (d.want && d.want !== lastWant) { lastWant = d.want; makeOffer(d.want); return }
    if (d.answer && offerId && d.forOffer === offerId && pc?.signalingState === 'have-local-offer') {
      try { await pc.setRemoteDescription({ type: 'answer', sdp: d.answer }) } catch (e) { onState?.(`error: ${e.message}`) }
    }
  }, (e) => onState?.(`error: ${e.message}`))

  return {
    get pc() { return pc },
    /** 받는 쪽이 이미 켜져 있을 때 다시 연결 */
    reconnect: () => { if (lastWant) makeOffer(lastWant) },
    stop: () => { dead = true; unsub(); pc?.close(); pc = null },
  }
}

/**
 * 받기(방송실PC) — 켜지면 연결을 요청하고, 들어온 소리를 onTrack으로. 끊기면 스스로 다시 요청한다.
 * onState: 'waiting'(보내는 쪽 기다림) | 'connecting' | 'connected' | 'disconnected' | 'failed' | 'error: …'
 */
export function startReceiver({ sid, docId, email, onTrack, onState, onPc }) {
  let pc = null
  let want = null
  let handled = null
  let dead = false
  let retry = null

  const ask = () => {
    if (dead) return
    clearTimeout(retry)
    want = rid()
    handled = null
    onState?.('waiting')
    setDoc(rtcRef(sid, docId), { want, wantAt: Date.now() }, { merge: true }).catch((e) => onState?.(`error: ${e.message}`))
  }
  const askLater = (ms) => { clearTimeout(retry); retry = setTimeout(ask, ms) }

  const unsub = onSnapshot(rtcRef(sid, docId), async (s) => {
    const d = s.data()
    if (dead || !d?.offer || d.forWant !== want || !d.offerId || d.offerId === handled) return
    handled = d.offerId
    clearTimeout(retry)
    pc?.close()
    const mine = new RTCPeerConnection({ iceServers: ICE_SERVERS })
    pc = mine
    onPc?.(mine)
    mine.addEventListener('connectionstatechange', () => {
      if (pc !== mine) return
      const st = mine.connectionState
      onState?.(st)
      if (st === 'failed') askLater(2000)
      else if (st === 'disconnected') askLater(6000) // 잠깐 끊김은 스스로 돌아오기도 함
      else if (st === 'connected') clearTimeout(retry)
    })
    mine.addEventListener('track', (e) => onTrack?.(e.streams[0] || new MediaStream([e.track])))
    onState?.('connecting')
    try {
      await mine.setRemoteDescription({ type: 'offer', sdp: d.offer })
      await mine.setLocalDescription(await mine.createAnswer())
      await waitIce(mine)
      if (dead || pc !== mine) return
      await updateDoc(rtcRef(sid, docId), { answer: mine.localDescription.sdp, forOffer: d.offerId, answerAt: Date.now(), answerBy: email })
      askLater(15000) // 15초 안에 연결이 안 되면 다시 요청(연결되면 취소)
    } catch (e) { onState?.(`error: ${e.message}`); askLater(3000) }
  }, (e) => onState?.(`error: ${e.message}`))

  ask()
  return {
    get pc() { return pc },
    reconnect: ask,
    stop: () => { dead = true; clearTimeout(retry); unsub(); pc?.close(); pc = null },
  }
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

/** 마이크 열기 — 울림 제거·소음 제거·자동 음량은 기본 끔(헤드셋·좋은 마이크 기준) */
export function openMic({ echo = false, noise = false, agc = false } = {}) {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: echo, noiseSuppression: noise, autoGainControl: agc, channelCount: 2, sampleRate: 48000 },
  })
}
