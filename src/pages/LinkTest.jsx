import { useEffect, useRef, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router-dom'
import {
  Alert, AppBar, Box, Button, Checkbox, Container, FormControlLabel, IconButton, LinearProgress, Paper, Stack, Toolbar, Typography,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import MicIcon from '@mui/icons-material/Mic'
import SpeakerIcon from '@mui/icons-material/Speaker'
import VolumeUpIcon from '@mui/icons-material/VolumeUp'
import Gate, { Denied } from '../components/Gate'
import { useAuth } from '../lib/auth'
import { useSession } from '../lib/data'
import { pathLabel, rtcStats, startReceiver, startSender } from '../lib/rtc'
import { useLevel } from '../lib/useLevel'
import { hasTurn, loadIceServers } from '../lib/turn'

const DOC = 'test'

/** 시험용 「삐」 소리 — 1초마다 짧게(지연을 귀로 비교) */
function beepStream() {
  const ctx = new AudioContext()
  const dest = ctx.createMediaStreamDestination()
  const gain = ctx.createGain()
  gain.gain.value = 0
  const osc = ctx.createOscillator()
  osc.frequency.value = 880
  osc.connect(gain).connect(dest)
  osc.start()
  const t = setInterval(() => {
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0.4, now)
    gain.gain.setValueAtTime(0, now + 0.12)
  }, 1000)
  dest.stream.stop = () => { clearInterval(t); ctx.close() }
  return dest.stream
}

function Stats({ s, role }) {
  if (!s) return null
  const delay = s.rttMs != null ? Math.round(s.rttMs / 2 + (s.bufferMs || 0)) : null
  const rows = [
    ['연결 방식', pathLabel(s)],
    ['왕복 시간', s.rttMs != null ? `${s.rttMs}ms` : '—'],
    role === 'recv' && ['받는 쪽 버퍼', s.bufferMs != null ? `${s.bufferMs}ms` : '—'],
    role === 'recv' && ['예상 지연(말 → 방송)', delay != null ? `약 ${delay}ms` : '—'],
    role === 'recv' && ['지터 / 손실', `${s.jitterMs ?? '—'}ms / ${s.lost ?? 0}개`],
    ['전송 속도', s.kbps != null ? `${s.kbps}kbps` : '—'],
  ].filter(Boolean)
  return (
    <Box component="table" sx={{ borderCollapse: 'collapse', '& td': { py: 0.5, pr: 3, fontSize: 15 } }}>
      <tbody>{rows.map(([k, v]) => <tr key={k}><td style={{ color: '#666' }}>{k}</td><td><b>{v}</b></td></tr>)}</tbody>
    </Box>
  )
}

/** 중계 서버(TURN) 준비 여부 — 학교 밖·방화벽 뒤에서는 이게 있어야 연결된다 */
function TurnNote({ turn }) {
  if (turn === null) return null
  return (
    <Typography variant="caption" color={turn ? 'success.main' : 'warning.main'} component="div" mt={1}>
      {turn ? '중계 서버(TURN) 준비됨 — 직접 연결이 막히면 중계로 연결합니다.' : '중계 서버 정보를 받지 못했습니다 — 같은 망(교내)에서만 연결될 수 있습니다.'}
    </Typography>
  )
}

const STATE = { waiting: '방송실PC를 기다리는 중…', new: '준비', connecting: '연결 중…', connected: '연결됨', disconnected: '끊김(다시 연결 중)', failed: '연결 실패', closed: '닫힘', answered: '응답 보냄 — 연결 중…' }

export default function LinkTest() {
  return <Gate title="음성 연결 시험" hint="교사 계정으로 로그인하세요."><LinkTestInner /></Gate>
}

function LinkTestInner() {
  const { sid } = useParams()
  const { email, student } = useAuth()
  const { data: s, error } = useSession(sid)
  const [role, setRole] = useState(null)
  if (error) return <Denied text="이 세션을 열 수 없습니다." />
  if (s === undefined) return null
  if (!s) return <Denied text="세션이 없습니다." />
  if (student) return <Denied text="교사 계정으로 로그인해 주세요." />
  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'background.default' }}>
      <AppBar position="static" elevation={0}>
        <Toolbar>
          <IconButton color="inherit" component={RouterLink} to={`/host/${sid}`}><ArrowBackIcon /></IconButton>
          <Typography variant="h6" fontWeight={800} flex={1}>음성 연결 시험 · {s.title}</Typography>
        </Toolbar>
      </AppBar>
      <Container maxWidth="md" sx={{ py: 3 }}>
        {!role ? (
          <Stack spacing={2}>
            <Alert severity="info">
              메인 PC(방송을 진행하는 PC)의 마이크 소리가 방송실PC로 바로 가는지 시험합니다. 두 PC에서 이 화면을 열고 각각 역할을 고르세요.
              어느 쪽을 먼저 눌러도 됩니다(끊기면 저절로 다시 연결).
            </Alert>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <Button size="large" variant="contained" startIcon={<MicIcon />} onClick={() => setRole('send')} sx={{ flex: 1, py: 3, fontSize: 18 }}>메인 PC (보내기)</Button>
              <Button size="large" variant="outlined" startIcon={<SpeakerIcon />} onClick={() => setRole('recv')} sx={{ flex: 1, py: 3, fontSize: 18 }}>방송실PC (받기)</Button>
            </Stack>
          </Stack>
        ) : role === 'send' ? <Sender sid={sid} email={email} /> : <Receiver sid={sid} email={email} />}
      </Container>
    </Box>
  )
}

function Sender({ sid, email }) {
  const [opts, setOpts] = useState({ echo: false, noise: false, agc: false, beep: false })
  const [stream, setStream] = useState(null)
  const [state, setState] = useState(null)
  const [stats, setStats] = useState(null)
  const [err, setErr] = useState(null)
  const [turn, setTurn] = useState(null)
  const link = useRef(null)
  const level = useLevel(stream)

  useEffect(() => () => { link.current?.stop(); stream?.getTracks().forEach((t) => t.stop()); stream?.stop?.() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let prev = null
    const t = setInterval(async () => { if (link.current?.pc) { prev = await rtcStats(link.current.pc, prev); setStats(prev) } }, 1000)
    return () => clearInterval(t)
  }, [])

  const start = async () => {
    setErr(null)
    try {
      link.current?.stop()
      stream?.getTracks().forEach((t) => t.stop()); stream?.stop?.()
      const st = opts.beep ? beepStream() : await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: opts.echo, noiseSuppression: opts.noise, autoGainControl: opts.agc, channelCount: 2, sampleRate: 48000 },
      })
      setStream(st)
      const iceServers = await loadIceServers(sid)
      setTurn(hasTurn(iceServers))
      link.current = startSender({ sid, docId: DOC, stream: st, email, iceServers, onState: setState })
    } catch (e) { setErr(e.name === 'NotAllowedError' ? '마이크 권한이 막혀 있습니다. 주소창 왼쪽 자물쇠에서 마이크를 허용해 주세요.' : e.message) }
  }
  const stop = () => { link.current?.stop(); link.current = null; stream?.getTracks().forEach((t) => t.stop()); stream?.stop?.(); setStream(null); setState(null); setStats(null) }

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography fontWeight={800} mb={1}>메인 PC — 보내기</Typography>
        <Stack direction="row" flexWrap="wrap" useFlexGap>
          <FormControlLabel control={<Checkbox checked={opts.beep} onChange={(e) => setOpts({ ...opts, beep: e.target.checked })} />} label="마이크 대신 「삐」 소리(1초마다)" />
          <FormControlLabel control={<Checkbox checked={opts.echo} disabled={opts.beep} onChange={(e) => setOpts({ ...opts, echo: e.target.checked })} />} label="울림 제거" />
          <FormControlLabel control={<Checkbox checked={opts.noise} disabled={opts.beep} onChange={(e) => setOpts({ ...opts, noise: e.target.checked })} />} label="소음 제거" />
          <FormControlLabel control={<Checkbox checked={opts.agc} disabled={opts.beep} onChange={(e) => setOpts({ ...opts, agc: e.target.checked })} />} label="자동 음량" />
        </Stack>
        <Typography variant="caption" color="text.secondary" component="div" mb={1.5}>
          헤드셋·좋은 마이크면 셋 다 끈 채가 가장 자연스럽습니다. 노트북 내장 마이크에 스피커를 켜 두면 「울림 제거」를 켜세요.
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="contained" onClick={start}>{state ? '다시 연결' : '연결 시작'}</Button>
          {state && <Button color="inherit" onClick={stop}>끊기</Button>}
        </Stack>
      </Paper>
      {err && <Alert severity="error">{err}</Alert>}
      {state && (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography fontWeight={800} mb={1} color={state === 'connected' ? 'success.main' : state === 'failed' ? 'error.main' : 'text.primary'}>
            {STATE[state] || state}
          </Typography>
          <Stack direction="row" spacing={1} alignItems="center" mb={1.5}>
            <MicIcon fontSize="small" />
            <LinearProgress variant="determinate" value={level * 100} sx={{ flex: 1, height: 10, borderRadius: 5 }} />
          </Stack>
          <Stats s={stats} role="send" />
          <TurnNote turn={turn} />
          {state === 'waiting' && <Typography variant="body2" color="text.secondary" mt={1}>방송실PC에서 이 시험 화면을 열고 「방송실PC (받기)」를 골라 두었는지 확인하세요.</Typography>}
          {state === 'failed' && <Alert severity="warning" sx={{ mt: 1 }}>직접 연결이 되지 않았습니다. 중계 서버로도 연결되지 않았습니다. 학교 방화벽이 막는 것 같습니다 — 정보부에 turn.cloudflare.com(443·3478) 허용을 요청하거나, Google Meet로 소리를 연결하세요.</Alert>}
        </Paper>
      )}
    </Stack>
  )
}

function Receiver({ sid, email }) {
  const [state, setState] = useState('waiting')
  const [stream, setStream] = useState(null)
  const [stats, setStats] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [turn, setTurn] = useState(null)
  const audio = useRef(null)
  const pcRef = useRef(null)
  const level = useLevel(stream)

  useEffect(() => {
    let r = null
    let dead = false
    loadIceServers(sid).then((iceServers) => {
      if (dead) return
      setTurn(hasTurn(iceServers))
      r = startReceiver({ sid, docId: DOC, email, iceServers, onState: setState, onTrack: setStream, onPc: (pc) => { pcRef.current = pc } })
    })
    let prev = null
    const t = setInterval(async () => { if (pcRef.current) { prev = await rtcStats(pcRef.current, prev); setStats(prev) } }, 1000)
    return () => { dead = true; clearInterval(t); r?.stop() }
  }, [sid, email])
  useEffect(() => { if (audio.current && stream) { audio.current.srcObject = stream; audio.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false)) } }, [stream])

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography fontWeight={800} mb={1}>방송실PC — 받기</Typography>
        <Typography fontWeight={800} mb={1} color={state === 'connected' ? 'success.main' : state === 'failed' ? 'error.main' : 'text.primary'}>
          {state === 'waiting' ? '메인 PC의 연결을 기다리는 중…' : STATE[state] || state}
        </Typography>
        <audio ref={audio} autoPlay />
        {stream && !playing && (
          <Button variant="contained" color="secondary" startIcon={<VolumeUpIcon />} onClick={() => audio.current.play().then(() => setPlaying(true))} sx={{ mb: 1.5 }}>소리 켜기</Button>
        )}
        <Stack direction="row" spacing={1} alignItems="center" mb={1.5}>
          <SpeakerIcon fontSize="small" />
          <LinearProgress variant="determinate" value={level * 100} color="success" sx={{ flex: 1, height: 10, borderRadius: 5 }} />
        </Stack>
        <Stats s={stats} role="recv" />
        <TurnNote turn={turn} />
        {state === 'failed' && <Alert severity="warning" sx={{ mt: 1 }}>직접 연결이 되지 않았습니다. 중계 서버로도 연결되지 않았습니다. 학교 방화벽이 막는 것 같습니다 — 정보부에 turn.cloudflare.com(443·3478) 허용을 요청하거나, Google Meet로 소리를 연결하세요.</Alert>}
      </Paper>
    </Stack>
  )
}
