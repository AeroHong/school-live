import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Firebase 웹 설정(VITE_FIREBASE_*)은 스마트교무실 .env를 같이 쓴다(같은 프로젝트 seonyoo-system)
export default defineConfig({
  plugins: [react()],
  envDir: '../smart-teachers-office',
  server: { port: 5190 },
})
