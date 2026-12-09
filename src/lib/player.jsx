import { useEffect, useRef, useState } from 'react'
import { Box, Button } from '@mui/material'
import VolumeUpIcon from '@mui/icons-material/VolumeUp'

/**
 * 중앙 관제 재생 — 방송자가 세션 playback에 재생 상태를 쓰고, 방송 화면을 연 모든 기기가 따라간다.
 * playback = { state: 'playing' | 'paused', at: 초(그 상태가 된 순간의 위치), updatedAt: 서버 시각 }
 * 재생 중이면 지금 위치 = at + (지금 - updatedAt). 2초 넘게 어긋나면 맞춘다(PC 시계 차이 정도는 넘어간다).
 */
export function positionOf(playback, nowMs = Date.now()) {
  if (!playback) return 0
  const at = Number(playback.at) || 0
  if (playback.state !== 'playing') return at
  const t0 = playback.updatedAt?.toMillis ? playback.updatedAt.toMillis() : nowMs
  return Math.max(0, at + (nowMs - t0) / 1000)
}

let apiPromise = null
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT) }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(s)
    })
  }
  return apiPromise
}

const DRIFT_SEC = 2

/**
 * 방송 상태를 따라 재생하는 플레이어. 사람이 직접 조작하지 못하게 덮개를 씌우고(소리 켜기만),
 * 처음엔 음소거로 자동 재생한다(브라우저 정책). onDuration으로 영상 길이를 알려 준다.
 */
export function SyncedPlayer({ videoId, playback, showSound = true, sound = false, onDuration, sx }) {
  const holder = useRef(null)
  const player = useRef(null)
  const [ready, setReady] = useState(false)
  const [muted, setMuted] = useState(true)
  const pb = useRef(playback)
  pb.current = playback
  const soundRef = useRef(sound)
  soundRef.current = sound

  useEffect(() => {
    let dead = false
    setReady(false)
    loadYouTubeApi().then((YT) => {
      if (dead || !holder.current) return
      const el = document.createElement('div')
      holder.current.innerHTML = ''
      holder.current.appendChild(el)
      player.current = new YT.Player(el, {
        videoId, width: '100%', height: '100%',
        playerVars: { controls: 0, disablekb: 1, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, fs: 0 },
        events: {
          onReady: (e) => {
            if (dead) return
            if (soundRef.current) { e.target.unMute(); e.target.setVolume(100); setMuted(false) } else e.target.mute()
            onDuration?.(e.target.getDuration())
            setReady(true)
          },
        },
      })
    })
    return () => { dead = true; try { player.current?.destroy() } catch { /* 이미 없어짐 */ } player.current = null }
  }, [videoId]) // eslint-disable-line react-hooks/exhaustive-deps

  // 방송 상태 따라가기 — 바뀔 때 바로, 그리고 3초마다 어긋남 확인
  useEffect(() => {
    if (!ready) return undefined
    const sync = () => {
      const p = player.current
      const b = pb.current
      if (!p?.getPlayerState) return
      const target = positionOf(b)
      const dur = p.getDuration?.() || 0
      const cur = p.getCurrentTime?.() || 0
      const state = p.getPlayerState() // 1 재생, 2 일시정지, 0 끝, 3 버퍼링, 5 대기
      if (b?.state === 'playing') {
        if (dur && target >= dur - 0.5) { if (state !== 0) p.seekTo(dur, true); return }
        if (Math.abs(cur - target) > DRIFT_SEC) p.seekTo(target, true)
        if (state !== 1 && state !== 3) p.playVideo()
      } else {
        if (state === 1 || state === 3) p.pauseVideo()
        if (Math.abs(cur - target) > 0.5) p.seekTo(target, true)
      }
    }
    sync()
    const t = setInterval(sync, 3000)
    return () => clearInterval(t)
  }, [ready, playback?.state, playback?.at, playback?.updatedAt?.toMillis?.()]) // eslint-disable-line react-hooks/exhaustive-deps

  // 방송실PC: 화면을 한 번 눌러 둔 뒤에는 처음부터 소리 켠 채로
  useEffect(() => { if (sound && ready) { player.current?.unMute?.(); player.current?.setVolume?.(100); setMuted(false) } }, [sound, ready])

  const unmute = () => { player.current?.unMute?.(); player.current?.setVolume?.(100); setMuted(false) }

  return (
    <Box sx={{ position: 'relative', bgcolor: 'black', ...sx }}>
      <Box ref={holder} sx={{ position: 'absolute', inset: 0, '& iframe': { width: '100%', height: '100%', border: 0 } }} />
      {/* 덮개 — 보는 사람이 멈추거나 넘기지 못하게(방송자가 제어) */}
      <Box sx={{ position: 'absolute', inset: 0 }} />
      {showSound && muted && ready && (
        <Button variant="contained" color="secondary" startIcon={<VolumeUpIcon />} onClick={unmute}
          sx={{ position: 'absolute', right: 16, bottom: 16, fontWeight: 800, boxShadow: 4 }}>
          소리 켜기
        </Button>
      )}
    </Box>
  )
}
