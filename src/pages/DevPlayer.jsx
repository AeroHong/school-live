import { useState } from 'react'
import { Box, Button, Stack, TextField, Typography } from '@mui/material'
import { SyncedPlayer } from '../lib/player'

// 개발용(npm run dev에서만): 로그인 없이 중앙 관제 재생 확인 — 아래 버튼이 방송자, 두 화면이 보는 쪽
export default function DevPlayer() {
  const [id, setId] = useState('M7lc1UVf-VE')
  const [pb, setPb] = useState({ state: 'paused', at: 0, updatedAt: { toMillis: () => Date.now() } })
  const set = (state, at) => setPb({ state, at, updatedAt: { toMillis: ((t) => () => t)(Date.now()) } })
  const cur = () => (pb.state === 'playing' ? pb.at + (Date.now() - pb.updatedAt.toMillis()) / 1000 : pb.at)
  return (
    <Stack spacing={2} p={2}>
      <Stack direction="row" spacing={1} alignItems="center">
        <TextField size="small" label="영상 ID" value={id} onChange={(e) => setId(e.target.value)} />
        <Button variant="contained" onClick={() => set('playing', cur())}>재생</Button>
        <Button onClick={() => set('paused', cur())}>멈춤</Button>
        <Button onClick={() => set(pb.state, cur() + 30)}>+30초</Button>
        <Typography>{pb.state} {Math.round(cur())}s</Typography>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
        <SyncedPlayer videoId={id} playback={pb} sx={{ aspectRatio: '16 / 9' }} />
        <SyncedPlayer videoId={id} playback={pb} sx={{ aspectRatio: '16 / 9' }} />
      </Box>
    </Stack>
  )
}
