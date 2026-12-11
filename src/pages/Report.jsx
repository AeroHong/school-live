import { useMemo, useState } from 'react'
import { Link as RouterLink, useParams } from 'react-router-dom'
import {
  Alert, AppBar, Box, Button, Chip, Container, FormControlLabel, GlobalStyles, IconButton, MenuItem, Paper, Stack, Switch, TextField,
  ToggleButton, ToggleButtonGroup, Toolbar, Tooltip, Typography,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import DownloadIcon from '@mui/icons-material/Download'
import PrintIcon from '@mui/icons-material/Print'
import Gate, { Denied } from '../components/Gate'
import { useAuth } from '../lib/auth'
import { useAuthors, useQuestions, useSession } from '../lib/data'
import { byClass, byStudent, fmtTime, reportSheets, safeFile, statusLabel, toRows } from '../lib/report'

export default function Report() {
  return <Gate hint="발표자·담당자 계정으로 로그인하세요."><ReportInner /></Gate>
}

function ReportInner() {
  const { sid } = useParams()
  const { email, isAdmin } = useAuth()
  const { data: s, error } = useSession(sid)
  const isHost = !!s && (s.hostEmails.includes(email) || s.owner === email || isAdmin)
  const { data: questions } = useQuestions(isHost ? sid : null, 'staff')
  const { data: authors } = useAuthors(sid, isHost)
  if (error) return <Denied text="이 세션을 볼 수 없습니다(없거나 권한이 없음)." />
  if (s === undefined) return null
  if (!s) return <Denied text="세션이 없습니다." />
  if (!isHost) return <Denied text="이 세션의 발표자·담당자만 질문 정리를 볼 수 있습니다." />
  return <ReportView sid={sid} s={s} questions={questions} authors={authors} />
}

const STATUS_COLOR = { '답변 완료': 'success', '승인 대기': 'warning', 숨김: 'default', '공개 중': 'primary', 미답변: 'default' }

/** 질문 정리 — 학급별·학생별·시간순 보기, 엑셀 받기, 학급마다 한 쪽씩 인쇄 */
export function ReportView({ sid, s, questions, authors }) {
  const [view, setView] = useState('class')
  const [grade, setGrade] = useState('all')
  const [cls, setCls] = useState('all')
  const [withPrivate, setWithPrivate] = useState(true)
  const [withHidden, setWithHidden] = useState(false)
  const [find, setFind] = useState('')
  const [err, setErr] = useState(null)

  const allRows = useMemo(() => toRows(questions, authors), [questions, authors])
  const grades = useMemo(() => [...new Set(allRows.map((r) => r.grade).filter(Boolean))].sort(), [allRows])
  const classes = useMemo(() => byClass(allRows.filter((r) => grade === 'all' || r.grade === Number(grade))).map((g) => ({ key: g.key, label: g.label })), [allRows, grade])
  const rows = useMemo(() => {
    const k = find.trim().toLowerCase()
    return allRows.filter((r) => (withPrivate || r.q.visibility !== 'private') && (withHidden || !r.q.hidden)
      && (grade === 'all' || r.grade === Number(grade)) && (cls === 'all' || r.classKey === cls)
      && (!k || r.q.text.toLowerCase().includes(k) || r.studentLabel.toLowerCase().includes(k) || (r.q.replies || []).some((x) => x.text.toLowerCase().includes(k))))
  }, [allRows, withPrivate, withHidden, grade, cls, find])

  const groups = useMemo(() => {
    if (view === 'class') return byClass(rows).map((g) => ({ key: g.key, title: g.label, sub: `질문 ${g.rows.length}개 · 학생 ${g.students}명`, rows: g.rows, showWho: true }))
    if (view === 'student') return byStudent(rows).map((g) => ({ key: g.key, title: g.label, sub: `${g.classLabel} · 질문 ${g.rows.length}개`, rows: g.rows, showWho: false }))
    return [{ key: 'all', title: '전체 질문(시간순)', sub: `질문 ${rows.length}개`, rows: rows.slice().sort((a, b) => a.at - b.at), showWho: true }]
  }, [rows, view])

  const stats = {
    q: rows.length, students: new Set(rows.map((r) => r.uid)).size, classes: new Set(rows.map((r) => r.classKey)).size,
    answered: rows.filter((r) => r.q.answered).length, replied: rows.filter((r) => r.q.replies?.length).length,
  }
  const scope = cls !== 'all' ? (classes.find((c) => c.key === cls)?.label || '') : grade !== 'all' ? `${grade}학년` : '전체'

  const download = async () => {
    setErr(null)
    try {
      const { buildXlsx, downloadBytes } = await import('../lib/xlsx')
      const d = new Date()
      const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
      downloadBytes(buildXlsx(reportSheets(rows)), `${safeFile(s.title)}_질문_${safeFile(scope)}_${ymd}.xlsx`)
    } catch (e) { setErr(`엑셀 파일을 만들지 못했습니다: ${e.message}`) }
  }

  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'background.default', '@media print': { bgcolor: 'white' } }}>
      <GlobalStyles styles={{ '@media print': { '.no-print': { display: 'none !important' }, '@page': { size: 'A4', margin: '14mm' }, body: { background: 'white' } } }} />
      <AppBar position="sticky" className="no-print">
        <Toolbar sx={{ gap: 1 }}>
          <IconButton component={RouterLink} to={`/host/${sid}`} edge="start" aria-label="메인 PC로"><ArrowBackIcon /></IconButton>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="h6" noWrap lineHeight={1.2}>질문 정리</Typography>
            <Typography variant="caption" color="text.secondary" noWrap component="div">{s.title}</Typography>
          </Box>
          <Tooltip title="지금 고른 범위를 인쇄(학급별 보기는 학급마다 새 쪽)"><span>
            <Button color="inherit" startIcon={<PrintIcon />} disabled={!rows.length} onClick={() => window.print()}>인쇄·PDF</Button>
          </span></Tooltip>
          <Button variant="contained" startIcon={<DownloadIcon />} disabled={!rows.length} onClick={download}>엑셀 받기</Button>
        </Toolbar>
      </AppBar>

      <Container maxWidth="lg" sx={{ py: 2, '@media print': { maxWidth: 'none', p: 0 } }}>
        <Paper variant="outlined" className="no-print" sx={{ p: 1.75, mb: 2 }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} alignItems={{ md: 'center' }} flexWrap="wrap" useFlexGap>
            <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)}>
              <ToggleButton value="class">학급별</ToggleButton>
              <ToggleButton value="student">학생별</ToggleButton>
              <ToggleButton value="time">시간순</ToggleButton>
            </ToggleButtonGroup>
            <TextField select size="small" label="학년" value={grade} onChange={(e) => { setGrade(e.target.value); setCls('all') }} sx={{ width: 110 }}>
              <MenuItem value="all">전체</MenuItem>
              {grades.map((g) => <MenuItem key={g} value={String(g)}>{g}학년</MenuItem>)}
            </TextField>
            <TextField select size="small" label="학급" value={cls} onChange={(e) => setCls(e.target.value)} sx={{ width: 160 }}>
              <MenuItem value="all">전체</MenuItem>
              {classes.map((c) => <MenuItem key={c.key} value={c.key}>{c.label}</MenuItem>)}
            </TextField>
            <TextField size="small" label="찾기(질문·이름·답글)" value={find} onChange={(e) => setFind(e.target.value)} sx={{ width: 220 }} />
            <FormControlLabel control={<Switch size="small" checked={withPrivate} onChange={(e) => setWithPrivate(e.target.checked)} />} label="비공개 질문 포함" />
            <FormControlLabel control={<Switch size="small" checked={withHidden} onChange={(e) => setWithHidden(e.target.checked)} />} label="숨긴 질문 포함" />
          </Stack>
          <Stack direction="row" spacing={1} mt={1.5} flexWrap="wrap" useFlexGap>
            <Chip label={`질문 ${stats.q}개`} color="primary" />
            <Chip label={`학생 ${stats.students}명`} variant="outlined" />
            <Chip label={`학급 ${stats.classes}개`} variant="outlined" />
            <Chip label={`답변 완료 ${stats.answered}`} color="success" variant="outlined" />
            <Chip label={`답글 ${stats.replied}`} variant="outlined" />
          </Stack>
          <Typography variant="caption" color="text.secondary" component="div" mt={1}>
            엑셀·인쇄는 위에서 고른 범위만 담습니다. 엑셀에는 「전체(시간순)」 「학생별 요약」 시트와 학급마다 시트가 하나씩 들어갑니다.
            담임 선생님께는 학급을 골라 받거나 인쇄해 보내세요. 학생 이름·학번이 들어 있으니 필요한 분께만 전해 주세요.
          </Typography>
          {view === 'class' && groups.length > 1 && (
            <Stack direction="row" spacing={0.5} mt={1.25} flexWrap="wrap" useFlexGap>
              {groups.map((g) => <Chip key={g.key} size="small" clickable label={`${g.title} ${g.rows.length}`} onClick={() => document.getElementById(`g-${g.key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />)}
            </Stack>
          )}
        </Paper>

        {err && <Alert severity="error" sx={{ mb: 2 }} className="no-print">{err}</Alert>}
        {questions === undefined && <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>불러오는 중…</Typography>}
        {questions !== undefined && !rows.length && <Typography color="text.secondary" sx={{ py: 6, textAlign: 'center' }}>고른 범위에 질문이 없습니다.</Typography>}

        <Stack spacing={2}>
          {groups.map((g, i) => (
            <Paper key={g.key} id={`g-${g.key}`} variant="outlined"
              sx={{ p: 2, scrollMarginTop: 80, '@media print': { border: 0, p: 0, ...(view === 'class' && i > 0 ? { breakBefore: 'page' } : { breakInside: 'avoid-page' }) } }}>
              <Stack direction="row" alignItems="baseline" spacing={1} mb={1} sx={{ borderBottom: 2, borderColor: 'primary.main', pb: 0.75 }}>
                <Typography variant="h6" fontWeight={800}>{g.title}</Typography>
                <Typography variant="body2" color="text.secondary">{g.sub}</Typography>
                <Box flex={1} />
                <Typography variant="caption" color="text.secondary">{s.title}</Typography>
              </Stack>
              <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
                {g.rows.map((r) => <Row key={r.id} r={r} showWho={g.showWho} />)}
              </Stack>
            </Paper>
          ))}
        </Stack>
      </Container>
    </Box>
  )
}

function Row({ r, showWho }) {
  const st = statusLabel(r.q)
  return (
    <Box sx={{ py: 1, breakInside: 'avoid' }}>
      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap mb={0.25}>
        {showWho && <Typography variant="body2" fontWeight={800}>{r.studentLabel}</Typography>}
        <Typography variant="caption" color="text.secondary">{fmtTime(r.q.createdAt)}</Typography>
        {r.q.visibility === 'private' && <Chip size="small" label="비공개" sx={{ height: 20, fontSize: 11 }} />}
        <Chip size="small" variant="outlined" color={STATUS_COLOR[st] || 'default'} label={st} sx={{ height: 20, fontSize: 11 }} />
        {r.q.visibility === 'public' && r.q.likeCount > 0 && <Typography variant="caption" color="text.secondary">궁금해요 {r.q.likeCount}</Typography>}
      </Stack>
      <Typography sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', lineHeight: 1.6 }}>{r.q.text}</Typography>
      {(r.q.replies || []).map((x, i) => (
        <Box key={i} sx={{ mt: 0.5, pl: 1.25, borderLeft: 3, borderColor: x.role === '발표자' ? 'secondary.main' : 'primary.main' }}>
          <Typography variant="caption" fontWeight={700}>{x.role || '담당자'} {x.name || ''}</Typography>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{x.text}</Typography>
        </Box>
      ))}
    </Box>
  )
}
