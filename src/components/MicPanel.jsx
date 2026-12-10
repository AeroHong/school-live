import { useEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, LinearProgress, Paper, Stack, Typography } from '@mui/material'
import HeadphonesIcon from '@mui/icons-material/Headphones'
import LockIcon from '@mui/icons-material/Lock'
import MicIcon from '@mui/icons-material/Mic'
import MicOffIcon from '@mui/icons-material/MicOff'
import { openMic, startBroadcaster } from '../lib/rtc'
import { loadIceServers } from '../lib/turn'
import { useLevel } from '../lib/useLevel'

const MAIN = {
  waiting: ['방송실PC 기다리는 중', 'default'],
  connecting: ['방송실PC 연결 중…', 'warning'],
  connected: ['방송실PC 연결됨', 'success'],
  disconnected: ['방송실PC 끊김 — 다시 연결 중', 'warning'],
  failed: ['방송실PC 연결 실패 — 다시 연결 중', 'error'],
  closed: ['방송실PC 닫힘', 'default'],
}

/** 음성 송출 담당 — 세션 voiceEmail, 없으면 만든 사람 */
export const voiceOf = (s) => s.voiceEmail || s.owner

/**
 * 메인 PC 음성 — 음성 담당 한 명만 마이크를 켠다(세션 설정에서 지정). 다른 발표자·담당자에게는 누가 맡았는지만 보인다.
 */
export default function MicPanel({ sid, s, email, isManager, onOpenSettings }) {
  const voice = voiceOf(s)
  if (voice !== email) {
    const name = s.hostNames?.[voice] || voice
    return (
      <Paper variant="outlined" sx={{ p: 1.75 }}>
        <Stack direction="row" alignItems="baseline" spacing={1} mb={1}>
          <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>메인 PC 음성</Typography>
          <Box flex={1} />
          <Chip size="small" icon={<LockIcon />} label="음성 담당 아님" />
        </Stack>
        <Typography variant="body2">마이크는 <b>{name}</b> 계정만 켤 수 있습니다.</Typography>
        <Typography variant="caption" color="text.secondary" component="div" mt={0.5}>
          방송 소리가 섞이지 않게 음성은 한 사람만 보냅니다.{isManager ? ' 바꾸려면 세션 설정 › 발표자·담당자에서 「음성」을 고르세요.' : ' 바꾸려면 세션을 만든 선생님께 말씀하세요.'}
        </Typography>
        {isManager && onOpenSettings && <Button size="small" sx={{ mt: 1 }} onClick={onOpenSettings}>음성 담당 바꾸기</Button>}
      </Paper>
    )
  }
  return <VoiceSender sid={sid} email={email} />
}

/**
 * 이 PC 마이크 소리를 방송실PC와 시청 중인 선생님들께 바로 보낸다.
 * 연결은 켜 둔 채 마이크만 켜고 끈다(끄면 무음을 보냄 — 다시 켤 때 바로 나감).
 */
function VoiceSender({ sid, email }) {
  const [opts, setOpts] = useState({ echo: false, noise: false, agc: false })
  const [stream, setStream] = useState(null)
  const [state, setState] = useState(null)
  const [on, setOn] = useState(false)
  const [err, setErr] = useState(null)
  const [taken, setTaken] = useState(false)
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

  const stop = () => { link.current?.stop(); link.current = null; setStream(null); setState(null); setOn(false) }
  const start = async () => {
    setErr(null)
    setTaken(false)
    try {
      const [st, iceServers] = await Promise.all([openMic(opts), loadIceServers(sid)])
      st.getAudioTracks().forEach((t) => { t.enabled = false })
      link.current?.stop()
      setStream(st)
      setOn(false)
      link.current = startBroadcaster({
        sid, stream: st, email, iceServers, onState: setState,
        onTakenOver: () => { link.current = null; setStream(null); setState(null); setOn(false); setTaken(true) },
        onError: (e) => setErr(e.code === 'permission-denied' ? '음성을 보낼 권한이 없습니다. 세션 설정에서 이 계정이 음성 담당인지 확인하세요.' : e.message),
      })
    } catch (e) { setErr(e.name === 'NotAllowedError' ? '마이크 권한이 막혀 있습니다. 주소창 왼쪽 자물쇠에서 마이크를 허용해 주세요.' : e.message) }
  }
  const toggle = () => { const v = !on; stream?.getAudioTracks().forEach((t) => { t.enabled = v }); setOn(v) }
  const [label, color] = MAIN[state?.main] || [String(state?.main || ''), 'default']

  return (
    <Paper variant="outlined" sx={{ p: 1.75, ...(on && { borderColor: 'error.main', boxShadow: (t) => `0 0 0 1px ${t.palette.error.main}` }) }}>
      <Stack direction="row" alignItems="baseline" spacing={1} mb={1.25}>
        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>메인 PC 음성</Typography>
        <Typography variant="caption" color="text.secondary">이 PC 마이크 → 방송실PC·시청 선생님</Typography>
      </Stack>
      {!state ? (
        <>
          <Stack direction="row" flexWrap="wrap" useFlexGap sx={{ mb: 0.5 }}>
            <FormControlLabel control={<Checkbox size="small" checked={opts.echo} onChange={(e) => setOpts({ ...opts, echo: e.target.checked })} />} label="울림 제거" />
            <FormControlLabel control={<Checkbox size="small" checked={opts.noise} onChange={(e) => setOpts({ ...opts, noise: e.target.checked })} />} label="소음 제거" />
            <FormControlLabel control={<Checkbox size="small" checked={opts.agc} onChange={(e) => setOpts({ ...opts, agc: e.target.checked })} />} label="자동 음량" />
          </Stack>
          <Typography variant="caption" color="text.secondary" component="div" mb={1.25}>헤드셋·좋은 마이크면 모두 끈 채가 가장 자연스럽습니다. 노트북 내장 마이크에 스피커를 켜 두면 「울림 제거」를 켜세요.</Typography>
          <Button fullWidth variant="contained" size="large" startIcon={<MicIcon />} onClick={start}>음성 연결 시작</Button>
        </>
      ) : (
        <>
          <Stack direction="row" spacing={1} mb={1.25} flexWrap="wrap" useFlexGap>
            <Chip size="small" color={color} label={label} />
            <Chip size="small" icon={<HeadphonesIcon />} color={state.listeners ? 'primary' : 'default'} variant={state.listeners ? 'filled' : 'outlined'}
              label={`시청 선생님 ${state.listeners}명${state.connecting ? ` · 연결 중 ${state.connecting}` : ''}`} />
          </Stack>
          <Button fullWidth size="large" variant="contained" color={on ? 'error' : 'inherit'} startIcon={on ? <MicIcon /> : <MicOffIcon />} onClick={toggle}
            sx={{ py: 1.5, fontSize: 17, fontWeight: 800, ...(!on && { bgcolor: 'grey.200' }) }}>
            {on ? '마이크 켜짐 — 누르면 끔' : '마이크 꺼짐 — 누르면 켬'}
          </Button>
          <LinearProgress variant="determinate" value={level * 100} color={on ? 'error' : 'inherit'} sx={{ mt: 1.25, height: 8, borderRadius: 4 }} />
          <Stack direction="row" spacing={1} mt={1}>
            <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>영상이 나오는 동안은 꺼 두세요. 이 창을 닫으면 음성이 끊깁니다.</Typography>
            <Button size="small" color="inherit" onClick={() => link.current?.reconnect()}>다시 연결</Button>
            <Button size="small" color="inherit" onClick={stop}>끝내기</Button>
          </Stack>
        </>
      )}
      {state?.main === 'waiting' && <Alert severity="info" sx={{ mt: 1 }}>방송실PC에서 「방송 화면 — 방송실PC」 링크를 열고 화면을 한 번 눌러 두세요.</Alert>}
      {taken && <Alert severity="warning" sx={{ mt: 1 }}>다른 창(또는 다른 PC)에서 같은 계정으로 음성을 시작해 이 창의 음성은 멈췄습니다. 마이크는 한 곳에서만 켜집니다.</Alert>}
      {err && <Alert severity="error" sx={{ mt: 1 }}>{err}</Alert>}
    </Paper>
  )
}
