// 학교 계정 이메일 → 학생 정보. 학생 계정은 '입학연도4 + 학번5'@도메인(예: 202510307 → 1학년 3반 7번)

export const SUPER_ADMINS = ['hckgood@gmail.com', 'hckgood@seonyoo.hs.kr'] // firestore.rules의 SUPER와 같게

export function studentOf(email) {
  const m = /^(\d{4})(\d)(\d{2})(\d{2})@/.exec(String(email || '').toLowerCase())
  if (!m) return null
  return { hakbeon: `${m[2]}${m[3]}${m[4]}`, grade: Number(m[2]), ban: Number(m[3]), num: Number(m[4]) }
}

export const domainOf = (email) => String(email || '').toLowerCase().split('@')[1] || ''

/** 쉼표·줄바꿈으로 적은 이메일 목록 → 소문자·중복 제거 */
export const parseEmails = (text) => [...new Set(String(text || '').split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter((s) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)))]
