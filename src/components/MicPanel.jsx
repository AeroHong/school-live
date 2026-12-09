import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, LinearProgress, Paper, Stack, Typography } from '@mui/material'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import { openMic, startSender } from '../lib/rtc'
import { useLevel } from '../lib/useLevel'

export const VOICE_DOC = 'main'

const STATE = {
  waiting: ['방송실PC를 기다리는 중', 'default'],
  connecting: ['방송실PC와 연결 중…', 'warning'],
  new: ['방송실PC와 연결 중…', 'warning'],
  connected: ['방송실PC 연결됨', 'success'],
  disconnected: ['끊김 — 다시 연결 중', 'warning'],
  failed: ['연결 실패 — 다시 연결 중', 'error'],
  closed: ['닫힘', 'default'],
}

/**
 * 메인 PC 음성 — 이 PC 마이크 소리를 방송실PC(방송 화면 › 방송실PC)로 바로 보낸다.
 * 연결은 켜 둔 채 마이크만 켜고 끈다(끄면 무음을 보냄 — 다시 켤 때 바로 나감).
 */
export default function MicPanel({ sid, email }) {
  const [opts, setOpts] = useState({ echo: false, noise: false, agc: false })
  const [stream, setStream] = useState(null)
  const [state, setState] = useState(null)
  const [on, setOn] = useState(false)
  const [err, setErr] = useState(null)
  const link = useRef(null)
  const level = useLevel(on ? stream : null)

  useEffect(() => () => { link.current?.stop() }, [])
  useEffect(() => () => { stream?.getTracks().forEach((t) => t.stop()) }, [stream])
  // 방송 중에 실수로 창을 닫지 않게
  useEffect(() => {
    if (!state) return undefined
    const warn = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [!!state]) // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    setErr(null)
    try {
      const st = await openMic(opts)
      st.getAudioTracks().forEach((t) => { t.enabled = false })
      link.current?.stop()
      setStream(st)
      setOn(false)
      link.current = startSender({ sid, docId: VOICE_DOC, stream: st, email, onState: setState })
    } catch (e) { setErr(e.name === 'NotAllowedError' ? '마이크 권한이 막혀 있습니다. 주소창 왼쪽 자물쇠에서 마이크를 허용해 주세요.' : e.message) }
  }
  const stop = () => { link.current?.stop(); link.current = null; setStream(null); setState(null); setOn(false) }
  const toggle = () => { const v = !on; stream?.getAudioTracks().forEach((t) => { t.enabled = v }); setOn(v) }
  const [label, color] = STATE[state] || [String(state || ''), 'default']

  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderColor: on ? 'error.main' : undefined, borderWidth: on ? 2 : 1 }}>
      {!state ? (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
          <Typography fontWeight={700}>메인 PC 음성 <Typography component="span" variant="caption" color="text.secondary">— 이 PC 마이크를 방송실PC로</Typography></Typography>
          <Stack direction="row" flexWrap="wrap" useFlexGap>
            <FormControlLabel control={<Checkbox size="small" checked={opts.echo} onChange={(e) => setOpts({ ...opts, echo: e.target.checked })} />} label="울림 제거" />
            <FormControlLabel control={<Checkbox size="small" checked={opts.noise} onChange={(e) => setOpts({ ...opts, noise: e.target.checked })} />} label="소음 제거" />
            <FormControlLabel control={<Checkbox size="small" checked={opts.agc} onChange={(e) => setOpts({ ...opts, agc: e.target.checked })} />} label="자동 음량" />
          </Stack>
          <Box flex={1} />
          <Button variant="contained" startIcon={<MicIcon />} onClick={start}>음성 연결 시작</Button>
        </Stack>
      ) : (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }}>
          <Button size="large" variant="contained" color={on ? 'error' : 'inherit'} startIcon={on ? <MicIcon /> : <MicOffIcon />} onClick={toggle}
            sx={{ minWidth: 170, fontWeight: 800 }}>
            {on ? '마이크 켜짐' : '마이크 꺼짐'}
          </Button>
          <LinearProgress variant="determinate" value={level * 100} color={on ? 'error' : 'inherit'} sx={{ flex: 1, height: 10, borderRadius: 5, minWidth: 120 }} />
          <Chip size="small" color={color} label={label} />
          <Button size="small" color="inherit" onClick={() => link.current?.reconnect()}>다시 연결</Button>
          <Button size="small" color="inherit" onClick={stop}>음성 끝내기</Button>
        </Stack>
      )}
      {state === 'waiting' && <Typography variant="caption" color="text.secondary" component="div" mt={0.5}>방송실PC에서 「방송 화면 — 방송실PC」 링크를 열고 화면을 한 번 눌러 두세요.</Typography>}
      {state && <Typography variant="caption" color="text.secondary" component="div" mt={0.5}>영상이 나오는 동안은 마이크를 꺼 두세요. 이 창을 닫으면 음성이 끊깁니다.</Typography>}
      {err && <Alert severity="error" sx={{ mt: 1 }}>{err}</Alert>}
    </Paper>
  )
}
