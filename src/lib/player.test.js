import { describe, expect, it } from 'vitest'
import { positionOf } from './player'

const ts = (ms) => ({ toMillis: () => ms })

describe('재생 위치', () => {
  it('멈춤이면 그 위치, 재생 중이면 지난 시간만큼 더한다', () => {
    expect(positionOf(null)).toBe(0)
    expect(positionOf({ state: 'paused', at: 42, updatedAt: ts(0) }, 99_000)).toBe(42)
    expect(positionOf({ state: 'playing', at: 10, updatedAt: ts(1_000) }, 31_000)).toBe(40)
  })
})
