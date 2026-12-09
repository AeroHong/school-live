import { useState } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router-dom'
import {
  Alert, AppBar, Box, Button, Card, CardActionArea, CardContent, Chip, Container, Dialog, DialogActions, DialogContent, DialogTitle,
  Stack, TextField, Toolbar, Typography,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import Gate from '../components/Gate'
import { useAuth } from '../lib/auth'
import { byNew, createSession, saveAdmins, useMySessions } from '../lib/data'
import { domainOf, parseEmails } from '../lib/identity'

export default function Home() {
  return <Gate hint="교사 계정으로 로그인하면 내가 발표자·담당자인 세션이 보입니다. 학생은 교실 화면의 QR 코드로 들어오세요."><HomeInner /></Gate>
}

function HomeInner() {
  const { email, user, isAdmin, admins, signOut, student } = useAuth()
  const nav = useNavigate()
  const { data: sessions, error } = useMySessions(email, isAdmin)
  const [create, setCreate] = useState(null)
  const [adminText, setAdminText] = useState(null)

  const doCreate = async () => {
    const id = await createSession({ title: create.title.trim(), owner: email, ownerName: user.displayName || '', domains: parseDomains(create.domains) })
    setCreate(null)
    nav(`/host/${id}`)
  }

  return (
    <Box sx={{ minHeight: '100dvh', bgcolor: 'background.default' }}>
      <AppBar position="static" elevation={0}>
        <Toolbar>
          <Typography variant="h6" flex={1} color="primary">School Live</Typography>
          <Typography variant="body2" sx={{ mr: 1, opacity: 0.85 }}>{email}</Typography>
          <Button color="inherit" onClick={signOut}>로그아웃</Button>
        </Toolbar>
      </AppBar>
      <Container maxWidth="md" sx={{ py: 3 }}>
        {student && <Alert severity="info" sx={{ mb: 2 }}>학생은 교실 화면의 QR 코드를 찍어 들어오세요.</Alert>}
        <Stack direction="row" alignItems="center" mb={2} spacing={1}>
          <Typography variant="h6" fontWeight={800} flex={1}>세션</Typography>
          {isAdmin && <Button onClick={() => setAdminText(admins.join('\n'))}>관리자</Button>}
          {isAdmin && <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreate({ title: '', domains: domainOf(email).endsWith('gmail.com') ? '' : domainOf(email) })}>새 세션</Button>}
        </Stack>
        {error && <Alert severity="error">세션을 불러오지 못했습니다: {error.message}</Alert>}
        {sessions && !sessions.length && <Alert severity="info">내가 발표자·담당자인 세션이 없습니다.{isAdmin ? ' 「새 세션」으로 만드세요.' : ' 세션을 만든 선생님께 발표자·담당자로 넣어 달라고 하세요.'}</Alert>}
        <Stack spacing={1.5}>
          {(sessions || []).slice().sort(byNew).map((s) => (
            <Card key={s.id} variant="outlined">
              <CardActionArea component={RouterLink} to={`/host/${s.id}`}>
                <CardContent>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography fontWeight={700} flex={1}>{s.title}</Typography>
                    <Chip size="small" color={s.open ? 'success' : 'default'} label={s.open ? '질문 받는 중' : '질문 닫힘'} />
                    <Chip size="small" variant="outlined" label={s.hostRoles?.[email] || (s.owner === email ? '담당자' : '관리자')} />
                  </Stack>
                  <Typography variant="caption" color="text.secondary">{s.createdAt?.toDate?.().toLocaleString('ko-KR')} · 발표자·담당자 {s.hostEmails.length}명</Typography>
                </CardContent>
              </CardActionArea>
            </Card>
          ))}
        </Stack>
      </Container>

      <Dialog open={!!create} onClose={() => setCreate(null)} fullWidth maxWidth="sm">
        <DialogTitle>새 세션</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField label="제목" autoFocus value={create?.title || ''} onChange={(e) => setCreate({ ...create, title: e.target.value })} placeholder="예: 2학기 기말고사 안내 교육" />
            <TextField label="학교 계정 도메인" value={create?.domains || ''} onChange={(e) => setCreate({ ...create, domains: e.target.value })}
              helperText="이 도메인의 학생이 질문하고, 이 도메인 계정으로 교실 TV 화면을 엽니다. 여러 개면 쉼표로." placeholder="예: school.hs.kr" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreate(null)}>취소</Button>
          <Button variant="contained" disabled={!create?.title.trim() || !parseDomains(create?.domains).length} onClick={doCreate}>만들기</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={adminText !== null} onClose={() => setAdminText(null)} fullWidth maxWidth="sm">
        <DialogTitle>관리자(세션을 만들 수 있는 사람)</DialogTitle>
        <DialogContent>
          <TextField multiline minRows={4} fullWidth value={adminText || ''} onChange={(e) => setAdminText(e.target.value)} placeholder="이메일 한 줄에 하나" sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAdminText(null)}>취소</Button>
          <Button variant="contained" onClick={async () => { await saveAdmins(parseEmails(adminText)); setAdminText(null) }}>저장</Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}

const parseDomains = (text) => [...new Set(String(text || '').split(/[\s,;]+/).map((s) => s.trim().toLowerCase().replace(/^@/, '')).filter((s) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(s)))]
