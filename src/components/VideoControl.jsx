import { useEffect, useState } from 'react'
import { serverTimestamp } from 'firebase/firestore'
import { Box, Button, IconButton, Paper, Slider, Stack, Tooltip, Typography } from '@mui/material'
import PauseIcon from '@mui/icons-material/Pause'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import Replay10Icon from '@mui/icons-material/Replay10'
import Forward10Icon from '@mui/icons-material/Forward10'
import SkipPreviousIcon from '@mui/icons-material/SkipPrevious'
import { SyncedPlayer, positionOf } from '../lib/player'
import { updateSession } from '../lib/data'

const mmss = (t) => { const s = Math.max(0, Math.floor(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** 영상 제어(방송자) — 여기서 재생·멈춤·위치를 바꾸면 모든 방송 화면이 따라간다. 작은 화면은 확인용(소리 없음) */
export default function VideoControl({ sid, videoId, playback, onError }) {
  const [dur, setDur] = useState(0)
  const [now, setNow] = useState(Date.now())
  const [drag, setDrag] = useState(null)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [])
  const playing = playback?.state === 'playing'
  const pos = Math.min(dur || Infinity, positionOf(playback, now))
  const write = (state, at) => updateSession(sid, { playback: { state, at: Math.max(0, Math.min(dur || at, at)), updatedAt: serverTimestamp() } }).catch(onError)

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
        <SyncedPlayer videoId={videoId} playback={playback} showSound={false} onDuration={setDur} sx={{ width: 240, aspectRatio: '16 / 9', borderRadius: 1, overflow: 'hidden', flexShrink: 0 }} />
        <Box sx={{ flex: 1, width: '100%' }}>
          <Typography fontWeight={700} mb={0.5}>영상 제어 <Typography component="span" variant="caption" color="text.secondary">— 모든 방송 화면이 따라갑니다</Typography></Typography>
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Tooltip title="처음으로"><IconButton onClick={() => write('paused', 0)}><SkipPreviousIcon /></IconButton></Tooltip>
            <Tooltip title="10초 뒤로"><IconButton onClick={() => write(playback?.state || 'paused', pos - 10)}><Replay10Icon /></IconButton></Tooltip>
            <Button variant="contained" size="large" startIcon={playing ? <PauseIcon /> : <PlayArrowIcon />} onClick={() => write(playing ? 'paused' : 'playing', pos)} sx={{ minWidth: 130 }}>
              {playing ? '일시정지' : '재생'}
            </Button>
            <Tooltip title="10초 앞으로"><IconButton onClick={() => write(playback?.state || 'paused', pos + 10)}><Forward10Icon /></IconButton></Tooltip>
            <Typography variant="body2" className="num" sx={{ ml: 1, minWidth: 90 }}>{mmss(drag ?? pos)} / {dur ? mmss(dur) : '--:--'}</Typography>
          </Stack>
          <Slider size="small" min={0} max={dur || 1} step={1} value={drag ?? pos} disabled={!dur}
            onChange={(_, v) => setDrag(v)} onChangeCommitted={(_, v) => { setDrag(null); write(playback?.state || 'paused', v) }} />
        </Box>
      </Stack>
    </Paper>
  )
}
