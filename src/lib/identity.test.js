import { describe, expect, it } from 'vitest'
import { parseEmails, studentOf } from './identity'
import { youtubeId } from './youtube'

describe('학생 이메일', () => {
  it('입학연도+학번', () => {
    expect(studentOf('202510307@school.hs.kr')).toEqual({ hakbeon: '10307', grade: 1, ban: 3, num: 7 })
    expect(studentOf('teacher@school.hs.kr')).toBeNull()
  })
  it('이메일 목록', () => {
    expect(parseEmails('A@x.kr, b@x.kr\nA@x.kr bad')).toEqual(['a@x.kr', 'b@x.kr'])
  })
})

describe('YouTube 주소', () => {
  it.each([
    ['https://www.youtube.com/live/abcdefghijk?si=x', 'abcdefghijk'],
    ['https://youtu.be/abcdefghijk', 'abcdefghijk'],
    ['https://www.youtube.com/watch?feature=share&v=abcdefghijk', 'abcdefghijk'],
    ['abcdefghijk', 'abcdefghijk'],
    ['https://example.com', null],
  ])('%s', (url, id) => expect(youtubeId(url)).toBe(id))
})
