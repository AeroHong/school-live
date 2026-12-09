import { createTheme } from '@mui/material'

// 공통 테마 — Pretendard, 진한 남색(진행)·주황(방송 중·지금 답변)
export const theme = createTheme({
  palette: {
    primary: { main: '#3442a8' },
    secondary: { main: '#e8590c', contrastText: '#fff' },
    background: { default: '#f5f6fa' },
    text: { primary: '#1d2133', secondary: '#5f6577' },
    divider: '#e3e5ec',
  },
  typography: {
    fontFamily: "'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, system-ui, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif",
    button: { textTransform: 'none', fontWeight: 700, letterSpacing: 0 },
    h5: { fontWeight: 800, letterSpacing: '-0.02em' },
    h6: { fontWeight: 800, letterSpacing: '-0.02em' },
    subtitle1: { fontWeight: 700 },
  },
  shape: { borderRadius: 10 },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { wordBreak: 'keep-all', WebkitFontSmoothing: 'antialiased' },
        '.num': { fontVariantNumeric: 'tabular-nums' },
      },
    },
    MuiButton: { defaultProps: { disableElevation: true } },
    MuiPaper: { styleOverrides: { outlined: { borderColor: '#e3e5ec' } } },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: 'inherit' },
      styleOverrides: { root: { backgroundColor: '#fff', borderBottom: '1px solid #e3e5ec' } },
    },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 700, minHeight: 48 } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 700 } } },
    MuiTooltip: { defaultProps: { arrow: true } },
  },
})
