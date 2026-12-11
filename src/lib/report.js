// 질문 정리 — 학급별·학생별 묶기와 엑셀 시트 만들기(화면·파일이 같은 규칙을 쓴다)

const ms = (t) => (t?.toMillis ? t.toMillis() : typeof t === 'number' ? t : 0)
const pad = (n) => String(n).padStart(2, '0')
export const fmtTime = (t) => { const m = ms(t); if (!m) return ''; const d = new Date(m); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}` }

export const visLabel = (q) => (q.visibility === 'private' ? '비공개' : '공개')
export function statusLabel(q) {
  if (q.hidden) return '숨김'
  if (q.answered) return '답변 완료'
  if (q.visibility === 'public' && !q.approved) return '승인 대기'
  return q.visibility === 'public' ? '공개 중' : '미답변'
}
export const replyText = (q) => (q.replies || []).map((r) => `[${r.role || '담당자'}${r.name ? ` ${r.name}` : ''}] ${r.text}`).join('\n')

/** 질문 + 작성자 → 한 줄. 학번 '10307' → 1학년 3반 7번 */
export function toRows(questions, authors) {
  const byUid = new Map((authors || []).map((a) => [a.id, a]))
  return (questions || []).map((q) => {
    const a = byUid.get(q.authorUid)
    const m = /^(\d)(\d{2})(\d{2})$/.exec(a?.hakbeon || '')
    const grade = m ? Number(m[1]) : (q.grade || null)
    const ban = m ? Number(m[2]) : null
    const num = m ? Number(m[3]) : null
    return {
      q, id: q.id, uid: q.authorUid, hakbeon: a?.hakbeon || '', name: a?.name || '', grade, ban, num,
      classKey: ban ? `${grade}-${ban}` : grade ? `${grade}-?` : '?',
      classLabel: ban ? `${grade}학년 ${ban}반` : grade ? `${grade}학년(반 모름)` : '학번 모름',
      studentLabel: a ? `${a.hakbeon} ${a.name}`.trim() : grade ? `${grade}학년 학생(학번 모름)` : '학번 모름',
      at: ms(q.createdAt),
    }
  })
}

const cmpClass = (a, b) => (a.grade || 9) - (b.grade || 9) || (a.ban || 99) - (b.ban || 99)
const cmpStudent = (a, b) => cmpClass(a, b) || (a.num || 99) - (b.num || 99) || a.name.localeCompare(b.name, 'ko') || a.at - b.at

/** 학급별 묶음 [{ key, label, rows, students }] — 학급 순, 안에서는 번호·시간 순 */
export function byClass(rows) {
  const map = new Map()
  rows.slice().sort(cmpStudent).forEach((r) => {
    if (!map.has(r.classKey)) map.set(r.classKey, { key: r.classKey, label: r.classLabel, grade: r.grade, ban: r.ban, rows: [] })
    map.get(r.classKey).rows.push(r)
  })
  return [...map.values()].map((g) => ({ ...g, students: new Set(g.rows.map((r) => r.uid)).size }))
}

/** 학생별 묶음 [{ key, label, classLabel, rows }] — 학번 순 */
export function byStudent(rows) {
  const map = new Map()
  rows.slice().sort(cmpStudent).forEach((r) => {
    if (!map.has(r.uid)) map.set(r.uid, { key: r.uid, label: r.studentLabel, classLabel: r.classLabel, hakbeon: r.hakbeon, name: r.name, rows: [] })
    map.get(r.uid).rows.push(r)
  })
  return [...map.values()]
}

const Q_COLS = [
  { header: '학년', width: 6 }, { header: '반', width: 5 }, { header: '번호', width: 6 }, { header: '학번', width: 8 }, { header: '이름', width: 10 },
  { header: '질문', width: 60, wrap: true }, { header: '공개 범위', width: 9 }, { header: '상태', width: 10 }, { header: '궁금해요', width: 9 },
  { header: '질문 시각', width: 17 }, { header: '답글(발표자·담당자)', width: 60, wrap: true },
]
const qRow = (r) => [r.grade ?? '', r.ban ?? '', r.num ?? '', r.hakbeon, r.name, r.q.text, visLabel(r.q), statusLabel(r.q),
  r.q.visibility === 'public' ? (r.q.likeCount || 0) : '', fmtTime(r.q.createdAt), replyText(r.q)]

/** 엑셀 시트들: 전체(시간순) · 학생별 요약 · 학급마다 한 장 */
export function reportSheets(rows) {
  const all = rows.slice().sort((a, b) => a.at - b.at)
  const students = byStudent(rows)
  return [
    { name: '전체(시간순)', columns: Q_COLS, rows: all.map(qRow) },
    {
      name: '학생별 요약',
      columns: [{ header: '학년', width: 6 }, { header: '반', width: 5 }, { header: '번호', width: 6 }, { header: '학번', width: 8 }, { header: '이름', width: 10 },
        { header: '질문 수', width: 8 }, { header: '답변 완료', width: 9 }, { header: '답글 받음', width: 9 }, { header: '비공개', width: 8 }],
      rows: students.map((s) => { const r0 = s.rows[0]; return [r0.grade ?? '', r0.ban ?? '', r0.num ?? '', s.hakbeon, s.name, s.rows.length,
        s.rows.filter((r) => r.q.answered).length, s.rows.filter((r) => r.q.replies?.length).length, s.rows.filter((r) => r.q.visibility === 'private').length] }),
    },
    ...byClass(rows).map((g) => ({ name: g.ban ? `${g.grade}-${g.ban}` : g.label, columns: Q_COLS, rows: g.rows.map(qRow) })),
  ]
}

/** 파일 이름에 못 쓰는 글자 빼기 */
export const safeFile = (s) => String(s || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || '질문'
