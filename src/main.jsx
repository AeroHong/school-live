import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material'
import App from './App'
import { AuthProvider } from './lib/auth'

const theme = createTheme({
  palette: { primary: { main: '#3949ab' }, secondary: { main: '#e65100' } },
  typography: { fontFamily: "'Pretendard', 'Noto Sans KR', system-ui, sans-serif" },
  shape: { borderRadius: 10 },
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <AuthProvider><App /></AuthProvider>
      </BrowserRouter>
    </ThemeProvider>
  </React.StrictMode>,
)
