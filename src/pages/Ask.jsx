import { useEffect, useMemo, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router-dom'
import {
  Alert, AppBar, Box, Button, Container, Paper, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Toolbar, Typography,
} from '@mui/material'
import CampaignIcon from '@mui/icons-material/Campaign'
import LockIcon from '@mui/icons-material/Lock'
import PublicIcon from '@mui/icons-material/Public'
import Gate, { Denied } from '../components/Gate'
import QuestionCard from '../components/QuestionCard'
import { useAuth } from '../lib/auth'
import { ASK_GAP_SEC, DEFAULT_MAX_QUESTIONS, byLikes, byNew, askQuestion, deleteQuestion, saveAuthor, toggleLike, useMyAuthor, useMyLikes, useQuestions, useSession } from '../lib/data'
import { domainOf } from '../lib/identity'

const MAX = 500

/** 학생 질문(휴대폰·태블릿) — 교실 TV의 QR로 들어온다 */
export default function Ask() {
  return <Gate title="질문하기" hint="학교 구글 계정(학번@학교)으로 로그인하세요."><AskInner /></Gate>
}

function AskInner() {
  const { sid } = useParams()
  const { user, email, student, signOut } = useAuth()
  const { data: s, error } = useSession(sid)
  const inDomain = !!s && s.domains.includes(domainOf(email))
  const isStaff = !!s && s.hostEmails.includes(email)
  const { data: pub } = useQuestions(s ? sid : null, 'public')
  const { data: mine } = useQuestions(s && student ? sid : null, 'mine', user.uid)
  const { data: likes } = useMyLikes(s ? sid : null, user.uid)
  const liked = useMemo(() => new Set((likes || []).map((l) => l.qid)), [likes])
  const [tab, setTab] = useState('public')
  const [text, setText] = useState('')
  const [visibility, setVisibility] = useState('public')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [authorSaved, setAuthorSaved] = useState(false)
  const { data: myAuthor } = useMyAuthor(s && student ? sid : null, user.uid)
  const [now, setNow] = useState(Date.now())
  const authorInfo = student ? { email, hakbeon: student.hakbeon, name: (user.displayName || '').slice(0, 40), grade: student.grade } : null
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])

  // 작성자 정보(학번·이름) — 발표자·담당자만 본다
  useEffect(() => {
    if (!s || !student || !inDomain || authorSaved) return
    saveAuthor(sid, user.uid, authorInfo)
      .then(() => setAuthorSaved(true)).catch(() => {})
  }, [s, student, inDomain, authorSaved]) // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <Denied text="이 세션에 들어갈 수 없습니다 — 학교 구글 계정으로 로그인했는지 확인하세요." />
  if (s === undefined) return null
  if (!s) return <Denied text="세션이 없습니다." />
  if (!inDomain && !isStaff) return <Denied text="학교 구글 계정으로 로그인해 주세요." />

  const maxQ = s.maxQuestions || DEFAULT_MAX_QUESTIONS
  const asked = myAuthor?.asked || 0
  const wait = myAuthor?.lastAskAt?.toMillis ? Math.max(0, Math.ceil((myAuthor.lastAskAt.toMillis() + ASK_GAP_SEC * 1000 - now) / 1000)) : 0
  const left = Math.max(0, maxQ - asked)
  const submit = async () => {
    if (!text.trim() || wait > 0 || left <= 0) return
    setBusy(true)
    setMsg(null)
    try {
      await askQuestion(sid, { text: text.trim().slice(0, MAX), visibility, uid: user.uid, grade: student.grade, approval: s.approval, author: authorInfo })
      setText('')
      setTab('mine')
      setMsg({ kind: 'success', text: visibility === 'private' ? '비공개 질문을 보냈습니다. 발표자·담당자만 봅니다.' : s.approval ? '질문을 보냈습니다. 담당 선생님이 승인하면 모두에게 보입니다.' : '질문을 올렸습니다.' })
    } catch (e) {
      setMsg({ kind: 'error', text: !s.open ? '질문 받기가 닫혔습니다.' : `보내지 못했습니다. 질문은 ${ASK_GAP_SEC}초에 하나씩, ${maxQ}개까지 남길 수 있습니다.` })
    } finally { setBusy(false) }
  }
  const like = (q) => toggleLike(sid, q, user.uid, liked.has(q.id)).catch((e) => setMsg({ kind: 'error', text: e.message }))
  const pubList = (pub || []).slice().sort(byLikes)
  const myList = (mine || []).slice().sort(byNew)
  const statusOf = (q) => [
    q.answered && { label: '답변 완료', color: 'success' },
    q.hidden && { label: '숨김 처리됨' },
    !q.hidden && q.visibility === 'public' && !q.approved && { label: '승인 대기', color: 'warning' },
    !q.hidden && q.visibility === 'public' && q.approved && { label: '공개됨', color: 'primary' },
  ].filter(Boolean)

  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'grey.50', pb: 4 }}>
      <AppBar position="sticky" elevation={0}>
        <Toolbar variant="dense">
          <Typography fontWeight={800} flex={1} noWrap>{s.title}</Typography>
          {isStaff && <Button color="inherit" size="small" component={RouterLink} to={`/host/${sid}`}>발표자 화면</Button>}
          <Button color="inherit" size="small" onClick={signOut}>로그아웃</Button>
        </Toolbar>
      </AppBar>
      <Container maxWidth="sm" sx={{ pt: 1.5 }}>
        <Stack spacing={1.5}>
          {s.nowAnswering && (
            <Paper sx={{ p: 1.5, bgcolor: 'secondary.main', color: 'white' }}>
              <Stack direction="row" spacing={1} alignItems="flex-start">
                <CampaignIcon />
                <Box><Typography variant="caption" fontWeight={700}>지금 답변 중</Typography><Typography fontWeight={700}>{s.nowAnswering.text}</Typography></Box>
              </Stack>
            </Paper>
          )}
          {student ? (
            <Paper variant="outlined" sx={{ p: 1.5 }}>
              {s.open ? (
                <>
                  <TextField fullWidth multiline minRows={3} maxRows={8} placeholder="궁금한 점을 적어 주세요" value={text} onChange={(e) => setText(e.target.value.slice(0, MAX))} />
                  <Stack direction="row" spacing={1} alignItems="center" mt={1}>
                    <ToggleButtonGroup size="small" exclusive value={visibility} onChange={(_, v) => v && setVisibility(v)}>
                      <ToggleButton value="public"><PublicIcon fontSize="small" sx={{ mr: 0.5 }} />전체 공개</ToggleButton>
                      <ToggleButton value="private"><LockIcon fontSize="small" sx={{ mr: 0.5 }} />비공개</ToggleButton>
                    </ToggleButtonGroup>
                    <Box flex={1} />
                    <Typography variant="caption" color="text.secondary">{text.length}/{MAX}</Typography>
                    <Button variant="contained" disabled={busy || !text.trim() || wait > 0 || left <= 0} onClick={submit}>{wait > 0 ? `${wait}초` : '보내기'}</Button>
                  </Stack>
                  <Typography variant="caption" color="text.secondary" component="div" mt={1}>
                    {visibility === 'public'
                      ? `전체 공개: 다른 학생들에게는 이름 없이 「${student.grade}학년 학생」으로 보입니다${s.approval ? '(선생님 승인 후)' : ''}.`
                      : '비공개: 발표자·담당자 선생님만 봅니다.'} 선생님들께는 학번·이름이 보입니다. 남은 질문 {left}개({ASK_GAP_SEC}초에 하나씩).
                  </Typography>
                </>
              ) : <Typography color="text.secondary">지금은 질문을 받지 않습니다.</Typography>}
            </Paper>
          ) : <Alert severity="info">질문은 학생 계정으로만 남길 수 있습니다. 공개 질문은 볼 수 있습니다.</Alert>}
          {msg && <Alert severity={msg.kind} onClose={() => setMsg(null)}>{msg.text}</Alert>}
          <Paper variant="outlined">
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="fullWidth" sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tab value="public" label={`공개 질문 ${pubList.length}`} />
              {student && <Tab value="mine" label={`내 질문 ${myList.length}`} />}
            </Tabs>
            <Stack spacing={1} sx={{ p: 1.25 }}>
              {tab === 'public' && pubList.map((q) => (
                <QuestionCard key={q.id} q={q} who={`${q.grade}학년 학생`} status={q.answered ? [{ label: '답변 완료', color: 'success' }] : []}
                  liked={liked.has(q.id)} onLike={() => like(q)} highlight={s.nowAnswering?.qid === q.id} />
              ))}
              {tab === 'mine' && myList.map((q) => (
                <QuestionCard key={q.id} q={q} who="내 질문" status={statusOf(q)} highlight={s.nowAnswering?.qid === q.id}
                  actions={!q.answered && !q.replies?.length && <Button size="small" color="inherit" onClick={() => window.confirm('이 질문을 지울까요?') && deleteQuestion(sid, q.id)}>지우기</Button>} />
              ))}
              {((tab === 'public' && !pubList.length) || (tab === 'mine' && !myList.length)) && (
                <Typography color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>{tab === 'public' ? '아직 공개된 질문이 없습니다.' : '아직 남긴 질문이 없습니다.'}</Typography>
              )}
            </Stack>
          </Paper>
        </Stack>
      </Container>
    </Box>
  )
}
