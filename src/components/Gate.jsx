import { Alert, Box, Button, CircularProgress, Paper, Stack, Typography } from '@mui/material'
import GoogleIcon from '@mui/icons-material/Google'
import { useAuth } from '../lib/auth'

/** 로그인이 필요한 화면 — 확인 중이면 빙글, 로그아웃이면 학교 계정 로그인 */
export default function Gate({ children, title = 'School Live', hint = '학교 구글 계정으로 로그인하세요.' }) {
  const { user, signIn, error } = useAuth()
  if (user === undefined) return <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100dvh' }}><CircularProgress /></Box>
  if (user) return children
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100dvh', p: 2, bgcolor: 'background.default' }}>
      <Paper variant="outlined" sx={{ p: 4, maxWidth: 420, width: '100%', textAlign: 'center' }}>
        <Typography variant="h5" fontWeight={800} mb={1}>{title}</Typography>
        <Typography color="text.secondary" mb={3}>{hint}</Typography>
        <Button size="large" variant="contained" startIcon={<GoogleIcon />} onClick={signIn} fullWidth>Google 계정으로 로그인</Button>
        {error && <Alert severity="error" sx={{ mt: 2, textAlign: 'left' }}>{error}</Alert>}
        <Stack mt={2}><Typography variant="caption" color="text.secondary">카카오톡 등 앱 안 브라우저에서는 Google 로그인이 막힐 수 있습니다. 그럴 땐 Chrome·Safari로 여세요.</Typography></Stack>
      </Paper>
    </Box>
  )
}

export function Denied({ text }) {
  const { email, signOut } = useAuth()
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '100dvh', p: 2 }}>
      <Paper sx={{ p: 4, maxWidth: 440, textAlign: 'center' }}>
        <Typography fontWeight={700} mb={1}>{text}</Typography>
        <Typography variant="body2" color="text.secondary" mb={2}>지금 계정: {email}</Typography>
        <Button onClick={signOut}>다른 계정으로 로그인</Button>
      </Paper>
    </Box>
  )
}
