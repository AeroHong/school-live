import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { byClass, byStudent, reportSheets, statusLabel, toRows } from './report'
import { buildXlsx, sheetNames } from './xlsx'

const T = (m) => ({ toMillis: () => m })
const authors = [
  { id: 'a', hakbeon: '10307', name: '홍길동' },
  { id: 'b', hakbeon: '10301', name: '김철수' },
  { id: 'c', hakbeon: '20112', name: '이영희' },
]
const qs = [
  { id: 'q1', text: '첫 질문 <&>', visibility: 'public', approved: true, hidden: false, answered: true, authorUid: 'a', grade: 1, likeCount: 3, replies: [{ role: '발표자', name: '박선생', text: '답입니다' }], createdAt: T(3) },
  { id: 'q2', text: '비공개', visibility: 'private', approved: false, hidden: false, answered: false, authorUid: 'b', grade: 1, likeCount: 0, replies: [], createdAt: T(2) },
  { id: 'q3', text: '2학년', visibility: 'public', approved: false, hidden: false, answered: false, authorUid: 'c', grade: 2, likeCount: 0, replies: [], createdAt: T(1) },
  { id: 'q4', text: '작성자 없음', visibility: 'public', approved: true, hidden: true, answered: false, authorUid: 'z', grade: 3, likeCount: 0, replies: [], createdAt: T(4) },
]

describe('질문 정리', () => {
  const rows = toRows(qs, authors)
  it('학번으로 학년·반·번호', () => {
    expect(rows[0]).toMatchObject({ grade: 1, ban: 3, num: 7, classLabel: '1학년 3반', studentLabel: '10307 홍길동' })
    expect(rows[3]).toMatchObject({ grade: 3, ban: null, classLabel: '3학년(반 모름)' })
  })
  it('상태', () => {
    expect(qs.map(statusLabel)).toEqual(['답변 완료', '미답변', '승인 대기', '숨김'])
  })
  it('학급별·학생별 순서', () => {
    expect(byClass(rows).map((g) => g.label)).toEqual(['1학년 3반', '2학년 1반', '3학년(반 모름)'])
    expect(byClass(rows)[0].rows.map((r) => r.num)).toEqual([1, 7])
    expect(byStudent(rows).map((g) => g.label)).toEqual(['10301 김철수', '10307 홍길동', '20112 이영희', '3학년 학생(학번 모름)'])
  })
  it('엑셀 시트', () => {
    const sheets = reportSheets(rows)
    expect(sheets.map((s) => s.name)).toEqual(['전체(시간순)', '학생별 요약', '1-3', '2-1', '3학년(반 모름)'])
    expect(sheets[0].rows.map((r) => r[5])).toEqual(['2학년', '비공개', '첫 질문 <&>', '작성자 없음'])
    expect(sheets[0].rows[2][10]).toBe('[발표자 박선생] 답입니다')
    const files = unzipSync(buildXlsx(sheets))
    expect(Object.keys(files)).toContain('xl/worksheets/sheet5.xml')
    expect(strFromU8(files['xl/worksheets/sheet1.xml'])).toContain('첫 질문 &lt;&amp;&gt;')
    expect(strFromU8(files['xl/workbook.xml'])).toContain('name="학생별 요약"')
  })
  it('시트 이름 정리', () => {
    expect(sheetNames(['a/b', 'A/B', ''])).toEqual(['a b', 'A B(2)', '시트'])
  })
})
