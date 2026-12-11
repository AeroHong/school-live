import { useEffect, useMemo, useState } from 'react'
import { serverTimestamp } from 'firebase/firestore'
import { Link as RouterLink, useNavigate, useParams } from 'react-router-dom'
import {
  Alert, AppBar, Badge, Box, Button, Chip, Container, Dialog, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper, Radio,
  Snackbar, Stack, Switch, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Toolbar, Tooltip, Typography,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import CampaignIcon from '@mui/icons-material/Campaign'
import CheckIcon from '@mui/icons-material/Check'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import DeleteIcon from '@mui/icons-material/Delete'
import DoneAllIcon from '@mui/icons-material/DoneAll'
import ListAltIcon from '@mui/icons-material/ListAlt'
import MovieIcon from '@mui/icons-material/Movie'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import RadioIcon from '@mui/icons-material/Radio'
import SettingsIcon from '@mui/icons-material/Settings'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import Gate, { Denied } from '../components/Gate'
import QuestionCard from '../components/QuestionCard'
import VideoControl from '../components/VideoControl'
import MicPanel, { voiceOf } from '../components/MicPanel'
import TeacherPicker from '../components/TeacherPicker'
import { useAuth } from '../lib/auth'
import { ASK_GAP_SEC, DEFAULT_MAX_QUESTIONS, approveMany, byLikes, byNew, deleteQuestion, deleteSession, updateQuestion, updateSession, useAuthors, useQuestions, useSession } from '../lib/data'
import { youtubeId } from '../lib/youtube'

const ROLES = ['발표자', '담당자']

export default function Host() {
  return <Gate hint="발표자·담당자 계정으로 로그인하세요."><HostInner /></Gate>
}

function HostInner() {
  const { sid } = useParams()
  const { email, isAdmin, user } = useAuth()
  const { data: s, error } = useSession(sid)
  const isHost = !!s && (s.hostEmails.includes(email) || s.owner === email || isAdmin)
  const { data: questions } = useQuestions(isHost ? sid : null, 'staff')
  const { data: authors } = useAuthors(sid, isHost)

  if (error) return <Denied text="이 세션을 볼 수 없습니다(없거나 권한이 없음)." />
  if (s === undefined) return null
  if (!s) return <Denied text="세션이 없습니다." />
  if (!isHost) return <Denied text="이 세션의 발표자·담당자가 아닙니다." />
  return <HostView sid={sid} s={s} questions={questions} authors={authors} email={email} displayName={user.displayName} isAdmin={isAdmin} />
}

/** 메인 PC 콘솔 — 왼쪽 방송 제어(고정), 오른쪽 질문. 개발용 미리보기(/dev/ui)도 이 화면을 쓴다 */
export function HostView({ sid, s, questions, authors, email, displayName, isAdmin }) {
  const nav = useNavigate()
  const isManager = s.owner === email || isAdmin
  const [tab, setTab] = useState('pending')
  const [sort, setSort] = useState('new')
  const [showSettings, setShowSettings] = useState(false)
  const [toast, setToast] = useState(null)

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

  const myName = s.hostNames?.[email] || displayName || email.split('@')[0]
  const myRole = s.hostRoles?.[email] || '담당자'
  const origin = window.location.origin
  const vid = youtubeId(s.youtubeUrl)
  const screen = s.screen === 'radio' || !vid ? 'radio' : 'video'
  const say = (text, kind = 'success') => setToast({ text, kind, key: Date.now() })
  const run = async (fn, ok) => { try { await fn(); if (ok) say(ok) } catch (e) { say(e.message, 'error') } }
  const reply = (q, text) => updateQuestion(sid, q.id, { replies: [...(q.replies || []), { text, role: myRole, name: myName, email, at: Date.now() }] })
  const onAir = (q) => run(() => updateSession(sid, { nowAnswering: q ? { qid: q.id, text: q.text, grade: q.grade } : null }))
  // 질문 삭제 — 발표자·담당자 누구나. 방송 중인 질문이면 방송에서도 내린다. 되돌릴 수 없으니 확인
  const removeQ = (q) => {
    const short = q.text.length > 60 ? `${q.text.slice(0, 60)}…` : q.text
    if (!window.confirm(`이 질문을 삭제할까요? 되돌릴 수 없습니다.\n\n「${short}」`)) return
    run(async () => {
      if (s.nowAnswering?.qid === q.id) await updateSession(sid, { nowAnswering: null })
      await deleteQuestion(sid, q.id)
    }, '질문을 삭제했습니다.')
  }
  // 승인 대기를 한꺼번에 공개 — 질문이 쏟아질 때
  const approveAll = () => {
    const ids = groups.pending.map((q) => q.id)
    if (!ids.length || !window.confirm(`승인 대기 질문 ${ids.length}개를 모두 공개할까요?`)) return
    run(() => approveMany(sid, ids), `${ids.length}개를 공개했습니다.`)
  }
  const finishAir = () => run(async () => {
    const qid = s.nowAnswering?.qid
    await updateSession(sid, { nowAnswering: null })
    if (qid && (questions || []).some((q) => q.id === qid)) await updateQuestion(sid, qid, { answered: true })
  }, '답변 완료로 옮겼습니다.')
  const list = (groups[tab] || []).slice().sort(sort === 'likes' ? byLikes : byNew)
  const who = (q) => { const a = authorOf.get(q.authorUid); return a ? `${a.hakbeon} ${a.name}` : `${q.grade}학년` }

  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'background.default' }}>
      <AppBar position="sticky">
        <Toolbar sx={{ gap: 1 }}>
          <IconButton component={RouterLink} to="/" edge="start" aria-label="세션 목록"><ArrowBackIcon /></IconButton>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h6" noWrap lineHeight={1.2}>{s.title}</Typography>
            <Typography variant="caption" color="text.secondary" noWrap component="div">메인 PC · {myRole} {myName}</Typography>
          </Box>
          <Chip color={s.open ? 'success' : 'default'} variant={s.open ? 'filled' : 'outlined'}
            label={<FormControlLabel sx={{ m: 0, '& .MuiFormControlLabel-label': { fontWeight: 700, fontSize: 14 } }}
              control={<Switch size="small" color="default" checked={!!s.open} onChange={(e) => run(() => updateSession(sid, { open: e.target.checked }))} />}
              label={s.open ? '질문 받는 중' : '질문 닫힘'} />}
            sx={{ height: 36, pl: 0.5 }} />
          <Button component={RouterLink} to={`/report/${sid}`} target="_blank" color="inherit" startIcon={<ListAltIcon />} sx={{ flexShrink: 0 }}>질문 정리·받기</Button>
          {isManager && <Tooltip title="세션 설정"><IconButton onClick={() => setShowSettings(true)}><SettingsIcon /></IconButton></Tooltip>}
        </Toolbar>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: 2 }}>
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '380px 1fr', lg: '420px 1fr' }, alignItems: 'start' }}>
          {/* 왼쪽: 방송 제어 — 질문을 스크롤해도 늘 보이게 */}
          <Stack spacing={2} sx={{ position: { md: 'sticky' }, top: { md: 80 }, maxHeight: { md: 'calc(100dvh - 96px)' }, overflowY: { md: 'auto' }, pb: { md: 1 } }}>
            <Panel title="방송 화면" hint="방송실PC·시청 화면이 따라갑니다">
              <ToggleButtonGroup fullWidth exclusive value={screen} onChange={(_, v) => v && run(() => updateSession(sid, { screen: v }))} sx={{ mb: 1.5 }}>
                <ToggleButton value="video" disabled={!vid} sx={{ py: 1.25 }}><MovieIcon sx={{ mr: 1 }} />영상</ToggleButton>
                <ToggleButton value="radio" sx={{ py: 1.25 }}><RadioIcon sx={{ mr: 1 }} />라디오</ToggleButton>
              </ToggleButtonGroup>
              {screen === 'video'
                ? <VideoControl sid={sid} videoId={vid} playback={s.playback} onError={(e) => say(e.message, 'error')} />
                : <Typography variant="body2" color="text.secondary">라디오 화면: 지금 답하는 질문과 큰 QR이 나옵니다.{!vid && (isManager ? ' 영상을 틀려면 설정에 YouTube 주소를 넣으세요.' : '')}</Typography>}
            </Panel>

            <Panel title="지금 답변 중" accent={!!s.nowAnswering}>
              {s.nowAnswering ? (
                <>
                  <Typography variant="caption" sx={{ opacity: 0.85 }}>{s.nowAnswering.grade}학년 학생의 질문</Typography>
                  <Typography fontWeight={700} sx={{ fontSize: 17, my: 0.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{s.nowAnswering.text}</Typography>
                  <Stack direction="row" spacing={1} mt={1}>
                    <Button fullWidth variant="contained" color="inherit" sx={{ color: 'secondary.main', bgcolor: 'white', '&:hover': { bgcolor: 'grey.100' } }} startIcon={<CheckIcon />} onClick={finishAir}>답변 완료하고 내리기</Button>
                    <Button variant="outlined" color="inherit" onClick={() => onAir(null)}>내리기</Button>
                  </Stack>
                </>
              ) : <Typography variant="body2" color="text.secondary">질문 카드의 <b>「지금 답변」</b>을 누르면 방송 화면에 크게 뜹니다.</Typography>}
            </Panel>

            <MicPanel sid={sid} s={s} email={email} isManager={isManager} onOpenSettings={() => setShowSettings(true)} />

            <Panel title="링크">
              <Stack spacing={0.5}>
                <LinkRow label="방송 화면 — 방송실PC" hint="교실 TV로 송출, 한 대에서만" url={`${origin}/tv/${sid}?pc=broadcast`} onCopy={() => say('주소를 복사했습니다.')} />
                <LinkRow label="방송 시청 — 선생님들께 보낼 주소" hint="영상·질문·메인 PC 음성 · 학교 교사 계정" url={`${origin}/tv/${sid}`} onCopy={() => say('시청 주소를 복사했습니다. 선생님들께 보내 주세요.')} />
                <LinkRow label="학생 질문" hint="방송 화면 QR과 같은 주소" url={`${origin}/q/${sid}`} onCopy={() => say('주소를 복사했습니다.')} />
                <LinkRow label="음성 연결 시험" hint="메인 PC ↔ 방송실PC" url={`${origin}/link/${sid}`} onCopy={() => say('주소를 복사했습니다.')} />
              </Stack>
            </Panel>
          </Stack>

          {/* 오른쪽: 질문 */}
          <Paper variant="outlined" sx={{ minWidth: 0 }}>
            <Stack direction="row" alignItems="center" sx={{ borderBottom: 1, borderColor: 'divider', pr: 1.5 }}>
              <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" allowScrollButtonsMobile sx={{ flex: 1 }}>
                <Tab value="pending" label={<Badge color="error" badgeContent={groups.pending.length}><Box pr={1.5}>승인 대기</Box></Badge>} />
                <Tab value="public" label={<Count label="공개" n={groups.public.length} />} />
                <Tab value="private" label={<Badge color="primary" badgeContent={groups.private.length}><Box pr={1.5}>비공개</Box></Badge>} />
                <Tab value="answered" label={<Count label="답변 완료" n={groups.answered.length} />} />
                <Tab value="hidden" label={<Count label="숨김" n={groups.hidden.length} />} />
              </Tabs>
              <TextField select size="small" value={sort} onChange={(e) => setSort(e.target.value)} sx={{ width: 130, flexShrink: 0 }}>
                <MenuItem value="new">최신순</MenuItem>
                <MenuItem value="likes">궁금해요순</MenuItem>
              </TextField>
            </Stack>
            <Box sx={{ p: 1.5 }}>
              {tab === 'pending' && (s.approval || groups.pending.length > 0) && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} mb={1.25}>
                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>승인한 공개 질문만 학생들에게 보입니다. 학생들에게 작성자는 「n학년 학생」으로만 보입니다.
                    {isManager && s.approval && <> 질문이 너무 많으면 <b>설정 → 「공개 질문은 승인한 뒤 학생들에게 보이기」</b>를 끄면 바로 공개됩니다.</>}</Typography>
                  {groups.pending.length > 0 && <Button variant="contained" startIcon={<DoneAllIcon />} onClick={approveAll} sx={{ flexShrink: 0 }}>모두 승인 {groups.pending.length}</Button>}
                </Stack>
              )}
              {tab === 'private' && <Typography variant="body2" color="text.secondary" mb={1.25}>비공개 질문은 발표자·담당자만 봅니다. 「지금 답변」을 누르면 내용은 방송 화면에 뜨고 작성자는 뜨지 않습니다.</Typography>}
              {questions === undefined && <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>불러오는 중…</Typography>}
              {questions !== undefined && !list.length && <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>{EMPTY[tab]}</Typography>}
              <Stack spacing={1}>
                {list.map((q) => {
                  const live = s.nowAnswering?.qid === q.id
                  return (
                    <QuestionCard key={q.id} q={q} who={who(q)} highlight={live}
                      status={[live && { label: '방송 중', color: 'secondary' }, q.visibility === 'public' && !q.approved && !q.hidden && { label: '승인 대기', color: 'warning' }, q.answered && { label: '답변 완료', color: 'success' }].filter(Boolean)}
                      onReply={(t) => run(() => reply(q, t))}
                      actions={<>
                        {q.visibility === 'public' && !q.approved && <Button size="small" variant="contained" onClick={() => run(() => updateQuestion(sid, q.id, { approved: true, hidden: false }))}>승인(공개)</Button>}
                        <Button size="small" variant={live ? 'outlined' : 'contained'} color="secondary" startIcon={<CampaignIcon />} onClick={() => onAir(live ? null : q)}>
                          {live ? '방송에서 내리기' : '지금 답변'}
                        </Button>
                        <Button size="small" color={q.answered ? 'inherit' : 'success'} startIcon={!q.answered && <CheckIcon />} onClick={() => run(() => updateQuestion(sid, q.id, { answered: !q.answered }))}>{q.answered ? '답변 완료 취소' : '답변 완료'}</Button>
                        <Button size="small" color="inherit" startIcon={!q.hidden && <VisibilityOffIcon />} onClick={() => run(() => updateQuestion(sid, q.id, { hidden: !q.hidden }))}>{q.hidden ? '숨김 해제' : '숨김'}</Button>
                        <Tooltip title="질문 삭제(되돌릴 수 없음)"><IconButton size="small" aria-label="질문 삭제" onClick={() => removeQ(q)} sx={{ color: 'text.secondary', '&:hover': { color: 'error.main' } }}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                      </>} />
                  )
                })}
              </Stack>
            </Box>
          </Paper>
        </Box>
      </Container>

      {isManager && (
        <Dialog open={showSettings} onClose={() => setShowSettings(false)} fullWidth maxWidth="md" scroll="body">
          <DialogTitle sx={{ fontWeight: 800 }}>세션 설정</DialogTitle>
          <DialogContent>
            <Settings s={s} sid={sid} onCancel={() => setShowSettings(false)} onDone={(t) => { setShowSettings(false); say(t) }}
              onDelete={async () => { if (window.confirm(`세션 「${s.title}」을(를) 지웁니다. 질문은 남지만 화면에서 볼 수 없게 됩니다. 계속할까요?`)) { await deleteSession(sid); nav('/') } }} />
          </DialogContent>
        </Dialog>
      )}

      <Snackbar key={toast?.key} open={!!toast} autoHideDuration={toast?.kind === 'error' ? 6000 : 2500} onClose={() => setToast(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
        {toast ? <Alert severity={toast.kind} variant="filled" onClose={() => setToast(null)}>{toast.text}</Alert> : <span />}
      </Snackbar>
    </Box>
  )
}

const EMPTY = {
  pending: '승인을 기다리는 질문이 없습니다.',
  public: '공개된 질문이 없습니다.',
  private: '비공개 질문이 없습니다.',
  answered: '답변 완료한 질문이 없습니다.',
  hidden: '숨긴 질문이 없습니다.',
}

const Count = ({ label, n }) => <span>{label} <Box component="span" className="num" sx={{ color: 'text.secondary', fontWeight: 600 }}>{n}</Box></span>

/** 왼쪽 판 하나 — accent면 주황(방송 중) */
export function Panel({ title, hint, accent, children }) {
  return (
    <Paper variant={accent ? 'elevation' : 'outlined'} elevation={0}
      sx={{ p: 1.75, ...(accent && { bgcolor: 'secondary.main', color: 'white', '& .MuiTypography-root': { color: 'inherit' } }) }}>
      <Stack direction="row" alignItems="baseline" spacing={1} mb={1.25}>
        <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>{title}</Typography>
        {hint && <Typography variant="caption" sx={{ color: accent ? 'rgba(255,255,255,0.8)' : 'text.secondary' }}>{hint}</Typography>}
      </Stack>
      {children}
    </Paper>
  )
}

function LinkRow({ label, hint, url, onCopy }) {
  return (
    <Stack direction="row" alignItems="center" spacing={0.5} sx={{ py: 0.5 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" fontWeight={700} noWrap>{label}</Typography>
        <Typography variant="caption" color="text.secondary" noWrap component="div">{hint}</Typography>
      </Box>
      <Tooltip title="주소 복사"><IconButton onClick={() => navigator.clipboard.writeText(url).then(onCopy)}><ContentCopyIcon fontSize="small" /></IconButton></Tooltip>
      <Tooltip title="새 창에서 열기"><IconButton component="a" href={url} target="_blank" rel="noreferrer"><OpenInNewIcon fontSize="small" /></IconButton></Tooltip>
    </Stack>
  )
}

/** 세션 설정 — 세션 관리자(만든 사람)·관리자만 */
function Settings({ s, sid, onDone, onCancel, onDelete }) {
  const init = () => ({
    title: s.title, youtubeUrl: s.youtubeUrl || '', domains: s.domains.join(', '), approval: s.approval, maxQuestions: s.maxQuestions || DEFAULT_MAX_QUESTIONS,
    hosts: s.hostEmails.map((e) => ({ email: e, role: s.hostRoles?.[e] || '담당자', name: s.hostNames?.[e] || '' })),
    voice: voiceOf(s),
  })
  const [f, setF] = useState(init)
  const [err, setErr] = useState(null)
  const hostSet = useMemo(() => new Set(f.hosts.map((h) => h.email)), [f.hosts])
  useEffect(() => { setF(init()) }, [s.updatedAt?.toMillis?.()]) // eslint-disable-line react-hooks/exhaustive-deps
  const setHost = (i, patch) => setF({ ...f, hosts: f.hosts.map((h, j) => (j === i ? { ...h, ...patch } : h)) })
  const addHosts = (list) => {
    const have = new Set(f.hosts.map((h) => h.email))
    const fresh = list.filter((t) => !have.has(t.email) && have.add(t.email))
    if (fresh.length) setF({ ...f, hosts: [...f.hosts, ...fresh.map((t) => ({ email: t.email, role: '담당자', name: t.name || '' }))] })
  }
  const save = async () => {
    setErr(null)
    const domains = [...new Set(f.domains.split(/[\s,;]+/).map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean))]
    if (f.youtubeUrl.trim() && !youtubeId(f.youtubeUrl)) { setErr('YouTube 주소를 읽지 못했습니다. 영상 공유 주소(youtu.be/… 또는 youtube.com/watch?v=…)를 넣어 주세요.'); return }
    const hosts = f.hosts.some((h) => h.email === s.owner) ? f.hosts : [{ email: s.owner, role: '담당자', name: '' }, ...f.hosts]
    // 음성 담당은 발표자·담당자 중 한 명 — 목록에서 빠졌으면 만든 사람으로
    const voiceEmail = hosts.some((h) => h.email === f.voice) ? f.voice : s.owner
    try {
      await updateSession(sid, {
        title: f.title.trim() || s.title, youtubeUrl: f.youtubeUrl.trim(), domains, approval: f.approval,
        ...(f.youtubeUrl.trim() !== (s.youtubeUrl || '') ? { playback: { state: 'paused', at: 0, updatedAt: serverTimestamp() } } : {}),
        maxQuestions: Math.max(1, Math.min(50, Math.round(Number(f.maxQuestions) || DEFAULT_MAX_QUESTIONS))),
        hostEmails: hosts.map((h) => h.email),
        hostRoles: Object.fromEntries(hosts.map((h) => [h.email, h.role])),
        hostNames: Object.fromEntries(hosts.filter((h) => h.name.trim()).map((h) => [h.email, h.name.trim()])),
        voiceEmail,
      })
      onDone('설정을 저장했습니다.')
    } catch (e) { setErr(e.message) }
  }
  return (
    <Stack spacing={2.5} sx={{ pt: 1 }}>
      <TextField label="제목" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <TextField label="YouTube 영상 주소" value={f.youtubeUrl} onChange={(e) => setF({ ...f, youtubeUrl: e.target.value })}
        helperText="업로드한 영상(공개 범위 「일부 공개」, 퍼가기 허용) 또는 라이브 공유 주소. 바꾸면 재생 위치가 처음으로 돌아갑니다" />
      <TextField label="학교 계정 도메인" value={f.domains} onChange={(e) => setF({ ...f, domains: e.target.value })} helperText="이 도메인 학생이 질문하고, 이 도메인 계정으로 방송 화면을 엽니다. 여러 개면 쉼표로" />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
        <FormControlLabel sx={{ flex: 1 }} control={<Switch checked={!!f.approval} onChange={(e) => setF({ ...f, approval: e.target.checked })} />}
          label="공개 질문은 승인한 뒤 학생들에게 보이기" />
        <TextField size="small" type="number" label="학생 한 명당 질문 수" value={f.maxQuestions} inputProps={{ min: 1, max: 50 }} sx={{ width: 200 }}
          onChange={(e) => setF({ ...f, maxQuestions: e.target.value })} helperText={`${ASK_GAP_SEC}초에 하나씩`} />
      </Stack>
      <Box>
        <Typography fontWeight={800} mb={0.5}>발표자·담당자</Typography>
        <Typography variant="body2" color="text.secondary" mb={1.25}>질문 승인·답글·「지금 답변」·방송 제어를 할 수 있습니다. 작성자 학번·이름이 보입니다(학생들에게는 「n학년 학생」).
          <b> 「음성」으로 고른 한 명만</b> 메인 PC 마이크를 켜서 방송실PC·시청 선생님들께 소리를 보냅니다.</Typography>
        <Stack spacing={1}>
          {f.hosts.map((h, i) => (
            <Stack key={h.email} direction="row" spacing={1} alignItems="center">
              <Tooltip title="음성 담당(마이크를 켜는 사람)">
                <FormControlLabel sx={{ m: 0, flexShrink: 0 }} label={<Typography variant="caption" fontWeight={700} color={f.voice === h.email ? 'error.main' : 'text.secondary'}>음성</Typography>}
                  control={<Radio size="small" color="error" checked={f.voice === h.email} onChange={() => setF({ ...f, voice: h.email })} />} />
              </Tooltip>
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }} noWrap>{h.email}{h.email === s.owner ? ' (만든 사람)' : ''}</Typography>
              <TextField select size="small" value={h.role} onChange={(e) => setHost(i, { role: e.target.value })} sx={{ width: 110 }}>
                {ROLES.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
              </TextField>
              <TextField size="small" placeholder="답글에 보일 이름" value={h.name} onChange={(e) => setHost(i, { name: e.target.value })} sx={{ width: 160 }} />
              <IconButton size="small" disabled={h.email === s.owner} onClick={() => setF({ ...f, hosts: f.hosts.filter((_, j) => j !== i), ...(f.voice === h.email ? { voice: s.owner } : {}) })} aria-label="빼기"><DeleteIcon fontSize="small" /></IconButton>
            </Stack>
          ))}
          <TeacherPicker sid={sid} exclude={hostSet} onPick={addHosts} />
        </Stack>
      </Box>
      {err && <Alert severity="error">{err}</Alert>}
      <Stack direction="row" spacing={1} sx={{ pb: 1 }}>
        <Button color="error" onClick={onDelete}>세션 지우기</Button>
        <Box flex={1} />
        <Button color="inherit" onClick={onCancel}>닫기</Button>
        <Button variant="contained" onClick={save}>저장</Button>
      </Stack>
    </Stack>
  )
}
