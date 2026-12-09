import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Box, Stack, Typography } from '@mui/material'
import CampaignIcon from '@mui/icons-material/Campaign'
import FavoriteIcon from '@mui/icons-material/Favorite'
import QRCode from 'qrcode'
import Gate, { Denied } from '../components/Gate'
import { byLikes, useQuestions, useSession } from '../lib/data'
import { embedUrl, youtubeId } from '../lib/youtube'

/** 교실 TV — 영상(YouTube 라이브) + QR + 지금 답변 중 + 많이 궁금해한 공개 질문 */
export default function Tv() {
  return <Gate title="교실 TV 화면" hint="학교 계정(교사)으로 로그인하세요."><TvInner /></Gate>
}

function TvInner() {
  const { sid } = useParams()
  const { data: s, error } = useSession(sid)
  const { data: questions } = useQuestions(s ? sid : null, 'public')
  const [qr, setQr] = useState('')
  const askUrl = `${window.location.origin}/q/${sid}`
  useEffect(() => { QRCode.toDataURL(askUrl, { margin: 1, width: 360 }).then(setQr) }, [askUrl])
  const top = useMemo(() => (questions || []).filter((q) => !q.answered).sort(byLikes).slice(0, 4), [questions])

  if (error) return <Denied text="이 화면을 열 수 없습니다 — 학교 계정으로 로그인했는지 확인하세요." />
  if (s === undefined) return null
  if (!s) return <Denied text="세션이 없습니다." />
  const vid = youtubeId(s.youtubeUrl)
  const now = s.nowAnswering

  return (
    <Box sx={{ height: '100dvh', display: 'grid', gridTemplateColumns: '1fr 360px', gridTemplateRows: '1fr auto', bgcolor: '#0d1021', color: 'white', overflow: 'hidden' }}>
      <Box sx={{ position: 'relative', bgcolor: 'black' }}>
        {vid ? (
          <Box component="iframe" src={embedUrl(vid)} title="live" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
        ) : (
          <Stack sx={{ position: 'absolute', inset: 0 }} alignItems="center" justifyContent="center">
            <Typography variant="h4" fontWeight={800}>{s.title}</Typography>
            <Typography sx={{ opacity: 0.6, mt: 1 }}>곧 시작합니다</Typography>
          </Stack>
        )}
      </Box>
      <Stack sx={{ p: 2.5, gap: 2, overflow: 'hidden', borderLeft: '1px solid rgba(255,255,255,0.1)' }}>
        <Typography variant="h6" fontWeight={800} lineHeight={1.3}>{s.title}</Typography>
        <Box sx={{ bgcolor: 'white', borderRadius: 2, p: 1.5, textAlign: 'center' }}>
          {qr && <Box component="img" src={qr} alt="QR" sx={{ width: '100%', display: 'block' }} />}
          <Typography color="text.primary" fontWeight={800} mt={0.5}>{s.open ? '질문하려면 QR을 찍으세요' : '질문 받기가 닫혔습니다'}</Typography>
          <Typography color="text.secondary" variant="caption">학교 구글 계정 로그인 · 공개/비공개 선택</Typography>
        </Box>
        <Typography variant="body2" fontWeight={700} sx={{ opacity: 0.7 }}>많이 궁금해한 질문</Typography>
        <Stack gap={1} sx={{ overflow: 'hidden' }}>
          {top.map((q) => (
            <Box key={q.id} sx={{ bgcolor: 'rgba(255,255,255,0.08)', borderRadius: 1.5, p: 1.25 }}>
              <Typography variant="body2" sx={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{q.text}</Typography>
              <Stack direction="row" spacing={1} alignItems="center" mt={0.5} sx={{ opacity: 0.7 }}>
                <Typography variant="caption">{q.grade}학년</Typography>
                {q.likeCount > 0 && <><FavoriteIcon sx={{ fontSize: 13 }} /><Typography variant="caption">{q.likeCount}</Typography></>}
              </Stack>
            </Box>
          ))}
          {!top.length && <Typography variant="body2" sx={{ opacity: 0.5 }}>아직 공개된 질문이 없습니다.</Typography>}
        </Stack>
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
  )
}
