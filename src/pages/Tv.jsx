import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Box, Button, ButtonBase, Chip, Stack, Typography } from '@mui/material'
import CampaignIcon from '@mui/icons-material/Campaign'
import FavoriteIcon from '@mui/icons-material/Favorite'
import HeadphonesIcon from '@mui/icons-material/Headphones'
import MicIcon from '@mui/icons-material/Mic'
import VolumeUpIcon from '@mui/icons-material/VolumeUp'
import QRCode from 'qrcode'
import Gate, { Denied } from '../components/Gate'
import { byLikes, useQuestions, useSession } from '../lib/data'
import { youtubeId } from '../lib/youtube'
import { SyncedPlayer } from '../lib/player'
import { useAuth } from '../lib/auth'
import { MAIN_DOC, startReceiver } from '../lib/rtc'
import { loadIceServers } from '../lib/turn'

/**
 * 방송 화면 — 방송실PC(?pc=broadcast)에서 전체 화면(F11)으로 띄우면 교실 TV로 나간다.
 * 같은 주소(?pc 없이)를 선생님들께 보내면 시청 화면 — 「소리 켜기」로 영상 소리와 메인 PC 음성을 같이 듣는다(교사 계정).
 * 조작은 메인 PC(발표자 화면)에서 한다.
 *  · 영상 화면: 영상(YouTube) + 오른쪽 QR·많이 궁금해한 질문 + 아래 「지금 답변 중」 띠
 *  · 라디오 화면: 지금 답하는 질문을 가운데 크게, QR도 크게(방송 화질이 낮아도 읽히게)
 * 발표자 화면의 「영상 / 라디오」로 바꾸고, 영상 재생도 발표자 화면에서 한다(중앙 관제 — 여러 기기가 같이 따라감).
 */
export default function Tv() {
  return <Gate title="방송 화면" hint="학교 계정(교사)으로 로그인하세요."><TvInner /></Gate>
}

function useQr(url, width) {
  const [qr, setQr] = useState('')
  useEffect(() => { QRCode.toDataURL(url, { margin: 1, width }).then(setQr) }, [url, width])
  return qr
}

function TopQuestions({ list, big }) {
  return (
    <Stack gap={1} sx={{ overflow: 'hidden' }}>
      {list.map((q) => (
        <Box key={q.id} sx={{ bgcolor: 'rgba(255,255,255,0.08)', borderRadius: 1.5, p: big ? 1.5 : 1.25 }}>
          <Typography sx={{ fontSize: big ? 20 : 14, fontWeight: 600, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{q.text}</Typography>
          <Stack direction="row" spacing={1} alignItems="center" mt={0.5} sx={{ opacity: 0.7 }}>
            <Typography variant="caption" sx={{ fontSize: big ? 15 : 12 }}>{q.grade}학년</Typography>
            {q.likeCount > 0 && <><FavoriteIcon sx={{ fontSize: big ? 16 : 13 }} /><Typography variant="caption" sx={{ fontSize: big ? 15 : 12 }}>{q.likeCount}</Typography></>}
          </Stack>
        </Box>
      ))}
      {!list.length && <Typography sx={{ opacity: 0.5, fontSize: big ? 18 : 14 }}>아직 공개된 질문이 없습니다.</Typography>}
    </Stack>
  )
}

/** 라디오 화면(답변 중이 아닐 때) — 많이 궁금해한 질문을 큰 글씨로 2열 */
function RadioBoard({ list, total }) {
  const size = list.length <= 2 ? '4.4vh' : list.length <= 4 ? '3.6vh' : '3vh'
  return (
    <Stack sx={{ flex: 1, minHeight: 0, gap: '2vh' }}>
      <Stack direction="row" alignItems="baseline" spacing={1.5}>
        <FavoriteIcon sx={{ fontSize: '3.2vh', color: '#ff8a80', alignSelf: 'center' }} />
        <Typography sx={{ fontSize: '3.2vh', fontWeight: 800 }}>많이 궁금해한 질문</Typography>
        <Typography sx={{ fontSize: '2.4vh', opacity: 0.6 }}>{total}개</Typography>
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gap: '2vh', gridTemplateColumns: list.length === 1 ? '1fr' : '1fr 1fr', gridAutoRows: '1fr', overflow: 'hidden' }}>
        {list.map((q) => (
          <Stack key={q.id} sx={{ bgcolor: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 2.5, p: '2.2vh 1.6vw', minHeight: 0, justifyContent: 'space-between', gap: '1vh' }}>
            <Typography sx={{ fontSize: size, fontWeight: 700, lineHeight: 1.4, wordBreak: 'keep-all', overflowWrap: 'anywhere', display: '-webkit-box', WebkitLineClamp: list.length <= 2 ? 5 : 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {q.text}
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ opacity: 0.7 }}>
              <Typography sx={{ fontSize: '2.2vh' }}>{q.grade}학년</Typography>
              {q.likeCount > 0 && <><FavoriteIcon sx={{ fontSize: '2.2vh' }} /><Typography sx={{ fontSize: '2.2vh' }}>{q.likeCount}</Typography></>}
            </Stack>
          </Stack>
        ))}
      </Box>
    </Stack>
  )
}

/** 메인 PC 마이크 소리 받기(끊기면 저절로 다시 연결) — 방송실PC는 rtc/main, 시청 선생님은 rtc/{uid} */
function VoiceReceiver({ sid, docId, email, viewer, onState }) {
  const audio = useRef(null)
  useEffect(() => {
    let r = null
    let dead = false
    loadIceServers(sid).then((iceServers) => {
      if (dead) return
      r = startReceiver({
        sid, docId, email, iceServers, follow: true, removeOnStop: viewer, onState,
        onTrack: (st) => { if (audio.current) { audio.current.srcObject = st; audio.current.play().catch(() => {}) } },
      })
    })
    return () => { dead = true; r?.stop() }
  }, [sid, docId, email, viewer]) // eslint-disable-line react-hooks/exhaustive-deps
  return <audio ref={audio} autoPlay />
}

/** 시청 화면 오른쪽 위 — 처음엔 「소리 켜기」(브라우저는 한 번 눌러야 소리를 낸다), 켠 뒤엔 메인 PC 음성 상태 */
function ListenControl({ listening, voice, canVoice, onListen }) {
  if (!listening) {
    return (
      <Button variant="contained" color="secondary" size="large" startIcon={<VolumeUpIcon />} onClick={onListen}
        sx={{ position: 'fixed', top: 16, right: 16, zIndex: 10, fontWeight: 800, boxShadow: 6 }}>
        소리 켜기{canVoice ? ' · 영상과 메인 PC 음성' : ''}
      </Button>
    )
  }
  if (!canVoice) return null
  const [label, color] = voice === 'connected' ? ['메인 PC 음성 듣는 중', 'success']
    : voice === 'waiting' ? ['메인 PC 음성 기다리는 중', 'default']
      : String(voice || '').startsWith('error') ? ['음성 연결 오류', 'error'] : ['메인 PC 음성 연결 중…', 'warning']
  return <Chip icon={<HeadphonesIcon />} color={color} label={label} sx={{ position: 'fixed', top: 12, right: 12, zIndex: 10, fontWeight: 700, boxShadow: 3, ...(color === 'default' && { bgcolor: 'rgba(255,255,255,0.85)' }) }} />
}

/** 방송실PC 시작 덮개 — 브라우저는 화면을 한 번 눌러야 소리를 낸다 */
function ArmOverlay({ onArm }) {
  return (
    <ButtonBase onClick={onArm} sx={{ position: 'fixed', inset: 0, zIndex: 10, bgcolor: 'rgba(13,16,33,0.92)', color: 'white', flexDirection: 'column', gap: 2 }}>
      <Typography sx={{ fontSize: '5vh', fontWeight: 800 }}>방송실PC</Typography>
      <Typography sx={{ fontSize: '3vh' }}>화면을 한 번 눌러 방송을 시작하세요</Typography>
      <Typography sx={{ fontSize: '2vh', opacity: 0.7 }}>영상 소리와 메인 PC 음성이 이 PC에서 나옵니다 · F11로 전체 화면</Typography>
    </ButtonBase>
  )
}

function TvInner() {
  const { sid } = useParams()
  const [params] = useSearchParams()
  const broadcast = params.get('pc') === 'broadcast'
  const { email, user, student } = useAuth()
  const [armed, setArmed] = useState(false)
  const [listening, setListening] = useState(false)
  const [voice, setVoice] = useState(null)
  const { data: s, error } = useSession(sid)
  const { data: questions } = useQuestions(s ? sid : null, 'public')
  const askUrl = `${window.location.origin}/q/${sid}`
  const qrSmall = useQr(askUrl, 360)
  const qrBig = useQr(askUrl, 640)
  const top = useMemo(() => (questions || []).filter((q) => !q.answered).sort(byLikes), [questions])

  if (error) return <Denied text="이 화면을 열 수 없습니다 — 학교 계정으로 로그인했는지 확인하세요." />
  if (s === undefined) return null
  if (!s) return <Denied text="세션이 없습니다." />
  const vid = youtubeId(s.youtubeUrl)
  const now = s.nowAnswering
  const radio = s.screen === 'radio' || !vid

  // 방송실PC: 한 번 눌러 시작 / 시청 화면: 「소리 켜기」 후 메인 PC 음성(교사 계정만 — 학생은 영상 소리만)
  const extra = broadcast
    ? (armed ? <VoiceReceiver sid={sid} docId={MAIN_DOC} email={email} /> : <ArmOverlay onArm={() => setArmed(true)} />)
    : (<>
      <ListenControl listening={listening} voice={voice} canVoice={!student} onListen={() => setListening(true)} />
      {listening && !student && <VoiceReceiver sid={sid} docId={user.uid} email={email} viewer onState={setVoice} />}
    </>)

  if (radio) {
    return (<>{extra}
      <Box sx={{ height: '100dvh', display: 'grid', gridTemplateColumns: '1fr 30vw', bgcolor: '#0d1021', color: 'white', overflow: 'hidden' }}>
        <Stack sx={{ p: '4vh 4vw', gap: '3vh', minWidth: 0 }}>
          <Stack direction="row" alignItems="center" spacing={1.5}>
            <MicIcon sx={{ fontSize: '5vh', color: '#ff9800' }} />
            <Typography sx={{ fontSize: '4.2vh', fontWeight: 800 }} noWrap>{s.title}</Typography>
          </Stack>
          {now ? (
            <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', bgcolor: '#e65100', borderRadius: 3, p: '4vh 3vw' }}>
              <Stack direction="row" spacing={1} alignItems="center" mb="2vh">
                <CampaignIcon sx={{ fontSize: '4.5vh' }} />
                <Typography sx={{ fontSize: '3.2vh', fontWeight: 700, opacity: 0.9 }}>지금 답변 중 · {now.grade}학년 학생의 질문</Typography>
              </Stack>
              <Typography sx={{ fontSize: now.text.length > 120 ? '4.4vh' : now.text.length > 60 ? '5.4vh' : '6.6vh', fontWeight: 800, lineHeight: 1.35, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>
                {now.text}
              </Typography>
            </Box>
          ) : top.length ? (
            <RadioBoard list={top.slice(0, 6)} total={top.length} />
          ) : (
            <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '2px dashed rgba(255,255,255,0.25)', borderRadius: 3 }}>
              <Typography sx={{ fontSize: '5vh', fontWeight: 800, opacity: 0.8, textAlign: 'center', lineHeight: 1.4 }}>
                {s.open ? <>궁금한 점을 질문해 주세요<br /><span style={{ fontSize: '3.2vh', opacity: 0.8 }}>오른쪽 QR을 휴대폰 카메라로 찍으세요</span></> : '질문 받기가 끝났습니다'}
              </Typography>
            </Box>
          )}
        </Stack>
        <Stack sx={{ p: '4vh 2vw', gap: '2.5vh', borderLeft: '1px solid rgba(255,255,255,0.1)', overflow: 'hidden', justifyContent: 'center' }}>
          <Box sx={{ bgcolor: 'white', borderRadius: 2, p: '1.5vh', textAlign: 'center' }}>
            {qrBig && <Box component="img" src={qrBig} alt="QR" sx={{ width: '100%', display: 'block' }} />}
            <Typography color="text.primary" fontWeight={800} sx={{ fontSize: '2.6vh', mt: 0.5 }}>{s.open ? 'QR을 찍어 질문하세요' : '질문 받기가 닫혔습니다'}</Typography>
            <Typography color="text.secondary" sx={{ fontSize: '1.8vh' }}>학교 구글 계정 · 공개/비공개 선택</Typography>
          </Box>
          {now && top.filter((q) => q.id !== now.qid).length > 0 && (
            <Typography sx={{ fontSize: '2.2vh', opacity: 0.7, textAlign: 'center' }}>다른 질문 {top.filter((q) => q.id !== now.qid).length}개가 기다리고 있어요</Typography>
          )}
        </Stack>
      </Box>
    </>)
  }

  return (<>{extra}
    <Box sx={{ height: '100dvh', display: 'grid', gridTemplateColumns: '1fr 360px', gridTemplateRows: '1fr auto', bgcolor: '#0d1021', color: 'white', overflow: 'hidden' }}>
      {/* 방송자가 발표자 화면에서 재생·멈춤·위치를 정하면 모든 방송 화면이 따라간다(보는 쪽은 소리 켜기만) */}
      <SyncedPlayer videoId={vid} playback={s.playback} sound={broadcast ? armed : listening} showSound={false} />
      <Stack sx={{ p: 2.5, gap: 2, overflow: 'hidden', borderLeft: '1px solid rgba(255,255,255,0.1)' }}>
        <Typography variant="h6" fontWeight={800} lineHeight={1.3}>{s.title}</Typography>
        <Box sx={{ bgcolor: 'white', borderRadius: 2, p: 1.5, textAlign: 'center' }}>
          {qrSmall && <Box component="img" src={qrSmall} alt="QR" sx={{ width: '100%', display: 'block' }} />}
          <Typography color="text.primary" fontWeight={800} mt={0.5}>{s.open ? '질문하려면 QR을 찍으세요' : '질문 받기가 닫혔습니다'}</Typography>
          <Typography color="text.secondary" variant="caption">학교 구글 계정 로그인 · 공개/비공개 선택</Typography>
        </Box>
        <Typography variant="body2" fontWeight={700} sx={{ opacity: 0.7 }}>많이 궁금해한 질문</Typography>
        <TopQuestions list={top.slice(0, 4)} />
      </Stack>
      {now && (
        <Box sx={{ gridColumn: '1 / -1', bgcolor: '#e65100', px: 3, py: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
          <CampaignIcon sx={{ fontSize: 40 }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={700} sx={{ opacity: 0.85 }}>지금 답변 중 · {now.grade}학년 학생의 질문</Typography>
            <Typography variant="h5" fontWeight={800} sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{now.text}</Typography>
          </Box>
        </Box>
      )}
    </Box>
  </>)
}
