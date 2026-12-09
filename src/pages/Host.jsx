import { useEffect, useMemo, useState } from 'react'
import { serverTimestamp } from 'firebase/firestore'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import {
  Alert, AppBar, Badge, Box, Button, Chip, Collapse, Container, FormControlLabel, IconButton, MenuItem, Paper, Stack, Switch, Tab, Tabs,
  TextField, ToggleButton, ToggleButtonGroup, Toolbar, Tooltip, Typography,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CampaignIcon from '@mui/icons-material/Campaign'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteIcon from '@mui/icons-material/Delete'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import SettingsIcon from '@mui/icons-material/Settings'
import Gate, { Denied } from '../components/Gate'
import QuestionCard from '../components/QuestionCard'
import VideoControl from '../components/VideoControl'
import MicPanel from '../components/MicPanel'
import { useAuth } from '../lib/auth'
import { ASK_GAP_SEC, DEFAULT_MAX_QUESTIONS, byLikes, byNew, deleteQuestion, deleteSession, updateQuestion, updateSession, useAuthors, useQuestions, useSession } from '../lib/data'
import { parseEmails } from '../lib/identity'
import { youtubeId } from '../lib/youtube'

const ROLES = ['발표자', '담당자']

export default function Host() {
  return <Gate hint="발표자·담당자 계정으로 로그인하세요."><HostInner /></Gate>
}

function HostInner() {
  const { sid } = useParams()
  const { email, isAdmin, user } = useAuth()
  const nav = useNavigate()
  const { data: s, error } = useSession(sid)
  const isHost = !!s && (s.hostEmails.includes(email) || s.owner === email || isAdmin)
  const isManager = !!s && (s.owner === email || isAdmin)
  const { data: questions } = useQuestions(isHost ? sid : null, 'staff')
  const { data: authors } = useAuthors(sid, isHost)
  const [tab, setTab] = useState('pending')
  const [sort, setSort] = useState('new')
  const [showSettings, setShowSettings] = useState(false)
  const [msg, setMsg] = useState(null)

  const authorOf = useMemo(() => new Map((authors || []).map((a) => [a.id, a])), [authors])
  const groups = useMemo(() => {
    const list = questions || []
    return {
      pending: list.filter((q) => q.visibility === 'public' && !q.approved && !q.hidden),
      public: list.filter((q) => q.visibility === 'public' && q.approved && !q.hidden && !q.answered),
      private: list.filter((q) => q.visibility === 'private' && !q.hidden && !q.answered),
      answered: list.filter((q) => q.answered && !q.hidden),
      hidden: list.filter((q) => q.hidden),
    }
  }, [questions])

  if (error) return <Denied text="이 세션을 볼 수 없습니다(없거나 권한이 없음)." />
  if (s === undefined) return null
  if (!s) return <Denied text="세션이 없습니다." />
  if (!isHost) return <Denied text="이 세션의 발표자·담당자가 아닙니다." />

  const myName = s.hostNames?.[email] || user.displayName || email.split('@')[0]
  const myRole = s.hostRoles?.[email] || '담당자'
  const origin = window.location.origin
  const run = async (fn, ok) => { try { await fn(); if (ok) setMsg({ kind: 'success', text: ok }) } catch (e) { setMsg({ kind: 'error', text: e.message }) } }
  const reply = (q, text) => updateQuestion(sid, q.id, { replies: [...(q.replies || []), { text, role: myRole, name: myName, email, at: Date.now() }] })
  const onAir = (q) => run(() => updateSession(sid, { nowAnswering: q ? { qid: q.id, text: q.text, grade: q.grade } : null }))
  const list = (groups[tab] || []).slice().sort(sort === 'likes' ? byLikes : byNew)
  const who = (q) => { const a = authorOf.get(q.authorUid); return a ? `${a.hakbeon} ${a.name}` : `${q.grade}학년` }

  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'grey.50' }}>
      <AppBar position="sticky" elevation={0}>
        <Toolbar sx={{ gap: 1 }}>
          <IconButton color="inherit" component={RouterLink} to="/"><ArrowBackIcon /></IconButton>
          <Typography variant="h6" fontWeight={800} flex={1} noWrap>{s.title}</Typography>
          <FormControlLabel sx={{ mr: 0 }} control={<Switch color="default" checked={s.open} onChange={(e) => run(() => updateSession(sid, { open: e.target.checked }))} />}
            label={s.open ? '질문 받는 중' : '질문 닫힘'} />
          {isManager && <IconButton color="inherit" onClick={() => setShowSettings((v) => !v)}><SettingsIcon /></IconButton>}
        </Toolbar>
      </AppBar>
      <Container maxWidth="lg" sx={{ py: 2 }}>
        <Stack spacing={2}>
          {msg && <Alert severity={msg.kind} onClose={() => setMsg(null)}>{msg.text}</Alert>}
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
              <Typography variant="body2" fontWeight={700}>링크</Typography>
              <LinkChip label="방송 화면 — 방송실PC" url={`${origin}/tv/${sid}?pc=broadcast`} />
              <LinkChip label="방송 화면 — 추가PC·관리자PC" url={`${origin}/tv/${sid}`} />
              <LinkChip label="음성 연결 시험(메인 PC ↔ 방송실PC)" url={`${origin}/link/${sid}`} />
              <LinkChip label="학생 질문(QR)" url={`${origin}/q/${sid}`} />
              <Box flex={1} />
              <Typography variant="body2" fontWeight={700}>방송 화면</Typography>
              <ToggleButtonGroup size="small" exclusive value={s.screen === 'radio' || !youtubeId(s.youtubeUrl) ? 'radio' : 'video'}
                onChange={(_, v) => v && run(() => updateSession(sid, { screen: v }))}>
                <ToggleButton value="video" disabled={!youtubeId(s.youtubeUrl)}>영상</ToggleButton>
                <ToggleButton value="radio">라디오</ToggleButton>
              </ToggleButtonGroup>
              <Typography variant="caption" color="text.secondary">나: {myRole} {myName}</Typography>
            </Stack>
          </Paper>
          {isManager && <Collapse in={showSettings}><Settings s={s} sid={sid} email={email} onDone={(t) => { setShowSettings(false); setMsg({ kind: 'success', text: t }) }}
            onDelete={async () => { if (window.confirm(`세션 「${s.title}」을(를) 지웁니다. 질문은 남지만 화면에서 볼 수 없게 됩니다. 계속할까요?`)) { await deleteSession(sid); nav('/') } }} /></Collapse>}
          {!youtubeId(s.youtubeUrl) && isManager && <Alert severity="info">YouTube 영상 주소가 없어 방송 화면은 라디오 화면으로 나옵니다. 영상을 틀려면 설정(톱니바퀴)에 넣어 주세요.</Alert>}

          <MicPanel sid={sid} email={email} />

          {youtubeId(s.youtubeUrl) && s.screen !== 'radio' && (
            <VideoControl sid={sid} videoId={youtubeId(s.youtubeUrl)} playback={s.playback} onError={(e) => setMsg({ kind: 'error', text: e.message })} />
          )}

          {s.nowAnswering && (
            <Paper sx={{ p: 1.5, bgcolor: 'secondary.main', color: 'white' }}>
              <Stack direction="row" spacing={1} alignItems="center">
                <CampaignIcon />
                <Typography fontWeight={700} flex={1}>지금 답변 중 · {s.nowAnswering.grade}학년 — {s.nowAnswering.text}</Typography>
                <Button color="inherit" variant="outlined" size="small" onClick={() => onAir(null)}>내리기</Button>
              </Stack>
            </Paper>
          )}

          <Paper variant="outlined">
            <Stack direction="row" alignItems="center" sx={{ borderBottom: 1, borderColor: 'divider', pr: 1 }}>
              <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" sx={{ flex: 1 }}>
                <Tab value="pending" label={<Badge color="error" badgeContent={groups.pending.length}><Box pr={1.5}>승인 대기</Box></Badge>} />
                <Tab value="public" label={`공개 ${groups.public.length}`} />
                <Tab value="private" label={<Badge color="primary" badgeContent={groups.private.length}><Box pr={1.5}>비공개</Box></Badge>} />
                <Tab value="answered" label={`답변 완료 ${groups.answered.length}`} />
                <Tab value="hidden" label={`숨김 ${groups.hidden.length}`} />
              </Tabs>
              <TextField select size="small" value={sort} onChange={(e) => setSort(e.target.value)} sx={{ width: 140 }}>
                <MenuItem value="new">최신순</MenuItem>
                <MenuItem value="likes">궁금해요순</MenuItem>
              </TextField>
            </Stack>
            <Box sx={{ p: 1.5 }}>
              {tab === 'pending' && s.approval && <Typography variant="caption" color="text.secondary" component="div" mb={1}>승인한 공개 질문만 학생들에게 보입니다(작성자 이름은 학생들에게 「n학년 학생」으로).</Typography>}
              {!list.length && <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>질문이 없습니다.</Typography>}
              <Stack spacing={1}>
                {list.map((q) => (
                  <QuestionCard key={q.id} q={q} who={who(q)} highlight={s.nowAnswering?.qid === q.id}
                    status={[q.visibility === 'public' && !q.approved && !q.hidden && { label: '승인 대기', color: 'warning' }, q.answered && { label: '답변 완료', color: 'success' }].filter(Boolean)}
                    onReply={(t) => run(() => reply(q, t))}
                    actions={<>
                      {q.visibility === 'public' && !q.approved && <Button size="small" variant="contained" onClick={() => run(() => updateQuestion(sid, q.id, { approved: true, hidden: false }))}>승인(공개)</Button>}
                      <Tooltip title={q.visibility === 'private' ? '비공개 질문도 TV에 내용이 뜹니다(작성자는 안 뜸)' : ''}>
                        <Button size="small" color="secondary" startIcon={<CampaignIcon />} onClick={() => onAir(q)}>지금 답변</Button>
                      </Tooltip>
                      <Button size="small" onClick={() => run(() => updateQuestion(sid, q.id, { answered: !q.answered }))}>{q.answered ? '답변 완료 취소' : '답변 완료'}</Button>
                      <Button size="small" color="inherit" onClick={() => run(() => updateQuestion(sid, q.id, { hidden: !q.hidden }))}>{q.hidden ? '숨김 해제' : '숨김'}</Button>
                      {isManager && q.hidden && <IconButton size="small" onClick={() => window.confirm('이 질문을 완전히 지울까요?') && run(() => deleteQuestion(sid, q.id))}><DeleteIcon fontSize="small" /></IconButton>}
                    </>} />
                ))}
              </Stack>
            </Box>
          </Paper>
        </Stack>
      </Container>
    </Box>
  )
}

function LinkChip({ label, url }) {
  return (
    <Stack direction="row" alignItems="center" sx={{ border: 1, borderColor: 'divider', borderRadius: 5, pl: 1.5 }}>
      <Typography variant="body2">{label}</Typography>
      <Tooltip title="주소 복사"><IconButton size="small" onClick={() => navigator.clipboard.writeText(url)}><ContentCopyIcon fontSize="small" /></IconButton></Tooltip>
      <Tooltip title="새 창"><IconButton size="small" component="a" href={url} target="_blank" rel="noreferrer"><OpenInNewIcon fontSize="small" /></IconButton></Tooltip>
    </Stack>
  )
}

/** 세션 설정 — 세션 관리자(만든 사람)·관리자만 */
function Settings({ s, sid, email, onDone, onDelete }) {
  const init = () => ({
    title: s.title, youtubeUrl: s.youtubeUrl || '', domains: s.domains.join(', '), approval: s.approval, maxQuestions: s.maxQuestions || DEFAULT_MAX_QUESTIONS,
    hosts: s.hostEmails.map((e) => ({ email: e, role: s.hostRoles?.[e] || '담당자', name: s.hostNames?.[e] || '' })),
  })
  const [f, setF] = useState(init)
  const [add, setAdd] = useState('')
  const [err, setErr] = useState(null)
  useEffect(() => { setF(init()) }, [s.updatedAt?.toMillis?.()]) // eslint-disable-line react-hooks/exhaustive-deps
  const setHost = (i, patch) => setF({ ...f, hosts: f.hosts.map((h, j) => (j === i ? { ...h, ...patch } : h)) })
  const addHosts = () => {
    const have = new Set(f.hosts.map((h) => h.email))
    setF({ ...f, hosts: [...f.hosts, ...parseEmails(add).filter((e) => !have.has(e)).map((e) => ({ email: e, role: '담당자', name: '' }))] })
    setAdd('')
  }
  const save = async () => {
    setErr(null)
    const domains = [...new Set(f.domains.split(/[\s,;]+/).map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean))]
    if (f.youtubeUrl.trim() && !youtubeId(f.youtubeUrl)) { setErr('YouTube 주소를 읽지 못했습니다. 라이브 공유 주소(youtube.com/live/… 또는 youtu.be/…)를 넣어 주세요.'); return }
    const hosts = f.hosts.some((h) => h.email === s.owner) ? f.hosts : [{ email: s.owner, role: '담당자', name: '' }, ...f.hosts]
    try {
      await updateSession(sid, {
        title: f.title.trim() || s.title, youtubeUrl: f.youtubeUrl.trim(), domains, approval: f.approval,
        ...(f.youtubeUrl.trim() !== (s.youtubeUrl || '') ? { playback: { state: 'paused', at: 0, updatedAt: serverTimestamp() } } : {}),
        maxQuestions: Math.max(1, Math.min(50, Math.round(Number(f.maxQuestions) || DEFAULT_MAX_QUESTIONS))),
        hostEmails: hosts.map((h) => h.email),
        hostRoles: Object.fromEntries(hosts.map((h) => [h.email, h.role])),
        hostNames: Object.fromEntries(hosts.filter((h) => h.name.trim()).map((h) => [h.email, h.name.trim()])),
      })
      onDone('설정을 저장했습니다.')
    } catch (e) { setErr(e.message) }
  }
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography fontWeight={800} mb={1.5}>세션 설정</Typography>
      <Stack spacing={2}>
        <TextField size="small" label="제목" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <TextField size="small" label="YouTube 영상 주소" value={f.youtubeUrl} onChange={(e) => setF({ ...f, youtubeUrl: e.target.value })}
          helperText="업로드한 영상(공개 범위 「일부 공개」, 퍼가기 허용) 또는 라이브 공유 주소" />
        <TextField size="small" label="학교 계정 도메인" value={f.domains} onChange={(e) => setF({ ...f, domains: e.target.value })} helperText="이 도메인 학생이 질문하고, 이 도메인 계정으로 TV 화면을 엽니다" />
        <FormControlLabel control={<Switch checked={f.approval} onChange={(e) => setF({ ...f, approval: e.target.checked })} />}
          label="공개 질문은 승인 후 학생들에게 보이기" />
        <TextField size="small" type="number" label="학생 한 명이 남길 수 있는 질문 수" value={f.maxQuestions} inputProps={{ min: 1, max: 50 }} sx={{ maxWidth: 280 }}
          onChange={(e) => setF({ ...f, maxQuestions: e.target.value })} helperText={`도배 방지 — 질문은 ${ASK_GAP_SEC}초에 하나씩`} />
        <Box>
          <Typography variant="body2" fontWeight={700} mb={1}>발표자·담당자 (질문 승인·답글·「지금 답변」)</Typography>
          <Stack spacing={1}>
            {f.hosts.map((h, i) => (
              <Stack key={h.email} direction="row" spacing={1} alignItems="center">
                <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>{h.email}{h.email === s.owner ? ' (만든 사람)' : ''}</Typography>
                <TextField select size="small" value={h.role} onChange={(e) => setHost(i, { role: e.target.value })} sx={{ width: 110 }}>
                  {ROLES.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
                </TextField>
                <TextField size="small" placeholder="답글에 보일 이름" value={h.name} onChange={(e) => setHost(i, { name: e.target.value })} sx={{ width: 160 }} />
                <IconButton size="small" disabled={h.email === s.owner} onClick={() => setF({ ...f, hosts: f.hosts.filter((_, j) => j !== i) })}><DeleteIcon fontSize="small" /></IconButton>
              </Stack>
            ))}
            <Stack direction="row" spacing={1}>
              <TextField size="small" fullWidth placeholder="이메일 추가(여러 명은 쉼표로)" value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addHosts()} />
              <Button onClick={addHosts} disabled={!parseEmails(add).length}>추가</Button>
            </Stack>
          </Stack>
        </Box>
        {err && <Alert severity="error">{err}</Alert>}
        <Stack direction="row" spacing={1}>
          <Button color="error" onClick={onDelete}>세션 지우기</Button>
          <Box flex={1} />
          <Button onClick={() => setF(init())}>되돌리기</Button>
          <Button variant="contained" onClick={save}>저장</Button>
        </Stack>
        <Chip size="small" variant="outlined" sx={{ alignSelf: 'flex-start' }} label="발표자·담당자에게는 작성자 학번·이름이 보이고, 학생들에게는 「n학년 학생」으로만 보입니다" />
      </Stack>
    </Paper>
  )
}
