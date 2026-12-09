import { useState } from 'react'
import { Box, Button, Chip, IconButton, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material'
import FavoriteIcon from '@mui/icons-material/Favorite'
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder'
import LockIcon from '@mui/icons-material/Lock'
import SendIcon from '@mui/icons-material/Send'

const time = (t) => t?.toDate?.().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) || ''

/** 답글 목록 — 발표자·담당자 표시 */
export function Replies({ replies }) {
  if (!replies?.length) return null
  return (
    <Stack spacing={0.75} mt={1}>
      {replies.map((r, i) => (
        <Box key={i} sx={{ pl: 1.5, borderLeft: 3, borderColor: r.role === '발표자' ? 'secondary.main' : 'primary.main', bgcolor: 'action.hover', borderRadius: 1, py: 0.75, pr: 1 }}>
          <Stack direction="row" spacing={0.75} alignItems="center" mb={0.25}>
            <Chip size="small" color={r.role === '발표자' ? 'secondary' : 'primary'} label={r.role || '담당자'} sx={{ height: 20, fontSize: 11 }} />
            <Typography variant="caption" fontWeight={700}>{r.name || ''}</Typography>
            <Typography variant="caption" color="text.secondary">{r.at ? new Date(r.at).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : ''}</Typography>
          </Stack>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{r.text}</Typography>
        </Box>
      ))}
    </Stack>
  )
}

/**
 * 질문 카드
 * @param who 머리에 보일 작성자('1학년 학생' 또는 발표자 화면의 '10307 홍길동')
 * @param status 상태 칩들 [{label, color}]
 * @param liked/onLike 「나도 궁금해요」(없으면 숫자만)
 * @param onReply 있으면 답글 입력칸
 * @param actions 오른쪽 아래 버튼들
 */
export default function QuestionCard({ q, who, status = [], liked, onLike, onReply, actions, highlight }) {
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async () => {
    if (!reply.trim()) return
    setBusy(true)
    try { await onReply(reply.trim()); setReply('') } finally { setBusy(false) }
  }
  return (
    <Paper variant="outlined" sx={{ p: 1.5, ...(highlight && { borderColor: 'secondary.main', borderWidth: 2, bgcolor: 'rgba(230,81,0,0.04)' }) }}>
      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap mb={0.5}>
        {q.visibility === 'private' && <Chip size="small" icon={<LockIcon sx={{ fontSize: 14 }} />} label="비공개" sx={{ height: 22 }} />}
        <Typography variant="caption" fontWeight={700}>{who}</Typography>
        <Typography variant="caption" color="text.secondary">{time(q.createdAt)}</Typography>
        {status.map((s) => <Chip key={s.label} size="small" color={s.color || 'default'} variant="outlined" label={s.label} sx={{ height: 22 }} />)}
        <Box flex={1} />
        {q.visibility === 'public' && (onLike ? (
          <Tooltip title="나도 궁금해요">
            <Button size="small" color={liked ? 'secondary' : 'inherit'} startIcon={liked ? <FavoriteIcon /> : <FavoriteBorderIcon />} onClick={onLike} sx={{ minWidth: 0 }}>
              {q.likeCount || 0}
            </Button>
          </Tooltip>
        ) : q.likeCount > 0 && <Chip size="small" icon={<FavoriteIcon sx={{ fontSize: 14 }} />} label={q.likeCount} sx={{ height: 22 }} />)}
      </Stack>
      <Typography sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 16 }}>{q.text}</Typography>
      <Replies replies={q.replies} />
      {onReply && (
        <Stack direction="row" spacing={1} mt={1} alignItems="flex-end">
          <TextField size="small" fullWidth multiline maxRows={6} placeholder="답글" value={reply} onChange={(e) => setReply(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send() }} />
          <IconButton color="primary" disabled={busy || !reply.trim()} onClick={send}><SendIcon /></IconButton>
        </Stack>
      )}
      {actions && <Stack direction="row" spacing={0.5} mt={1} justifyContent="flex-end" flexWrap="wrap" useFlexGap>{actions}</Stack>}
    </Paper>
  )
}
