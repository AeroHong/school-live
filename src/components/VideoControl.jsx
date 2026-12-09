import { useEffect, useState } from 'react'
import { serverTimestamp } from 'firebase/firestore'
import { Box, Button, IconButton, Slider, Stack, Tooltip, Typography } from '@mui/material'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import Replay10Icon from '@mui/icons-material/Replay10'
import Forward10Icon from '@mui/icons-material/Forward10'
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious'
import { SyncedPlayer, positionOf } from '../lib/player'
import { updateSession } from '../lib/data'

const mmss = (t) => { const s = Math.max(0, Math.floor(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** 영상 제어(메인 PC) — 여기서 재생·멈춤·위치를 바꾸면 모든 방송 화면이 따라간다. 작은 화면은 확인용(소리 없음) */
export default function VideoControl({ sid, videoId, playback, onError }) {
  const [dur, setDur] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [drag, setDrag] = useState(null)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  const playing = playback?.state === 'playing'
  const pos = Math.min(dur || Infinity, positionOf(playback, now))
  const write = (state, at) => updateSession(sid, { playback: { state, at: Math.max(0, Math.min(dur || at, at)), updatedAt: serverTimestamp() } }).catch(onError)

  return (
    <Stack spacing={1}>
      <Box sx={{ position: 'relative' }}>
        <SyncedPlayer videoId={videoId} playback={playback} showSound={false} onDuration={setDur} sx={{ width: '100%', aspectRatio: '16 / 9', borderRadius: 1.5, overflow: 'hidden' }} />
        <Box sx={{ position: 'absolute', left: 8, top: 8, px: 1, py: 0.25, borderRadius: 1, bgcolor: playing ? 'error.main' : 'rgba(0,0,0,0.6)', color: 'white', fontSize: 12, fontWeight: 800 }}>
          {playing ? '● 재생 중' : '멈춤'}
        </Box>
      </Box>
      <Box>
        <Slider size="small" min={0} max={dur || 1} step={1} value={drag ?? pos} disabled={!dur} sx={{ py: 1 }}
          onChange={(_, v) => setDrag(v)} onChangeCommitted={(_, v) => { setDrag(null); write(playback?.state || 'paused', v) }} />
        <Stack direction="row" justifyContent="space-between" sx={{ mt: -0.5 }}>
          <Typography variant="caption" className="num" color="text.secondary">{mmss(drag ?? pos)}</Typography>
          <Typography variant="caption" className="num" color="text.secondary">{dur ? mmss(dur) : '--:--'}</Typography>
        </Stack>
      </Box>
      <Stack direction="row" spacing={0.5} alignItems="center" justifyContent="center">
        <Tooltip title="처음으로(멈춤)"><IconButton onClick={() => write('paused', 0)}><SkipPreviousIcon /></IconButton></Tooltip>
        <Tooltip title="10초 뒤로"><IconButton onClick={() => write(playback?.state || 'paused', pos - 10)}><Replay10Icon /></IconButton></Tooltip>
        <Button variant="contained" size="large" color={playing ? 'inherit' : 'primary'} startIcon={playing ? <PauseIcon /> : <PlayArrowIcon />}
          onClick={() => write(playing ? 'paused' : 'playing', pos)} sx={{ flex: 1, maxWidth: 180, py: 1.1 }}>
          {playing ? '일시정지' : '재생'}
        </Button>
        <Tooltip title="10초 앞으로"><IconButton onClick={() => write(playback?.state || 'paused', pos + 10)}><Forward10Icon /></IconButton></Tooltip>
      </Stack>
    </Stack>
  )
}
