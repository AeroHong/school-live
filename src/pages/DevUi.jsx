import { useState } from 'react'
import { Box, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { HostView } from './Host'
import { AskView } from './Ask'

// 개발용(npm run dev에서만): 로그인 없이 화면 모양 확인 — 가짜 데이터, 저장은 안 됨(권한 오류는 무시)
const ts = (minAgo) => { const d = new Date(Date.now() - minAgo * 60000); return { toDate: () => d, toMillis: () => d.getTime() } }
const S = {
  title: '2학기 기말고사 안내 교육', owner: 'me@school.hs.kr', hostEmails: ['me@school.hs.kr', 'b@school.hs.kr'],
  hostRoles: { 'me@school.hs.kr': '발표자' }, hostNames: { 'me@school.hs.kr': '홍 선생님' }, domains: ['school.hs.kr'],
  open: true, approval: true, screen: 'video', youtubeUrl: 'https://youtu.be/M7lc1UVf-VE', playback: { state: 'paused', at: 0 },
  nowAnswering: { qid: 'q2', text: '시험 시간에 화장실에 가고 싶으면 어떻게 해야 하나요?', grade: 1 }, maxQuestions: 5,
}
const Q = [
  { id: 'q1', visibility: 'public', approved: false, text: '답안지에 이름을 잘못 쓰면 어떻게 고치나요?', grade: 2, authorUid: 'a1', createdAt: ts(1), likeCount: 0 },
  { id: 'q2', visibility: 'public', approved: true, text: '시험 시간에 화장실에 가고 싶으면 어떻게 해야 하나요?', grade: 1, authorUid: 'a2', createdAt: ts(4), likeCount: 12 },
  { id: 'q3', visibility: 'public', approved: true, text: '컴퓨터용 사인펜은 학교에서 나눠 주나요, 아니면 각자 준비해야 하나요?', grade: 1, authorUid: 'a3', createdAt: ts(6), likeCount: 5,
    replies: [{ role: '발표자', name: '홍 선생님', text: '고사실마다 여분이 있지만 되도록 각자 준비해 주세요.', at: Date.now() - 120000 }] },
  { id: 'q4', visibility: 'private', approved: false, text: '몸이 안 좋아서 별도 고사실에서 보고 싶어요.', grade: 2, authorUid: 'a4', createdAt: ts(8), likeCount: 0 },
  { id: 'q5', visibility: 'public', approved: true, answered: true, text: '시험 끝나고 바로 집에 가도 되나요?', grade: 2, authorUid: 'a1', createdAt: ts(15), likeCount: 3 },
]
const A = [{ id: 'a1', hakbeon: '20301', name: '김학생' }, { id: 'a2', hakbeon: '10512', name: '이학생' }, { id: 'a3', hakbeon: '10107', name: '박학생' }, { id: 'a4', hakbeon: '20218', name: '최학생' }]

export default function DevUi() {
  const [view, setView] = useState('host')
  return (
    <Box>
      <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)} sx={{ position: 'fixed', right: 8, bottom: 8, zIndex: 2000, bgcolor: 'white' }}>
        <ToggleButton value="host">메인 PC</ToggleButton>
        <ToggleButton value="ask">학생</ToggleButton>
      </ToggleButtonGroup>
      {view === 'host'
        ? <HostView sid="dev" s={S} questions={Q} authors={A} email="me@school.hs.kr" displayName="홍길동" isAdmin={false} />
        : (
          <Box sx={{ width: 390, mx: 'auto', border: '1px solid #ddd', minHeight: '100dvh' }}>
            <AskView sid="dev" s={S} uid="u1" student={{ grade: 1, hakbeon: '10512' }} isStaff={false} authorInfo={null}
              pub={Q.filter((q) => q.visibility === 'public' && q.approved)} mine={[Q[1]]} likes={[{ qid: 'q3' }]} myAuthor={{ asked: 1 }} signOut={() => {}} />
          </Box>
        )}
    </Box>
  )
}
