import { describe, expect, it } from 'vitest'
import { KEYS, KEY_BY_POS, MIC_POS, bounds } from './layout'

describe('layout', () => {
  it('has the 57 keys at the firmware positions', () => {
    expect(KEYS).toHaveLength(57)
    const missing = [24, 29, 54] // left row 4 col 0 / col 5, right row 4 col 0
    for (let p = 0; p < 60; p++) expect(KEY_BY_POS.has(p)).toBe(!missing.includes(p))
  })
  it('puts the mic key on the right thumb cluster, inner side', () => {
    const mic = KEY_BY_POS.get(MIC_POS)!
    expect(mic.hand).toBe('R')
    const rightXs = KEYS.filter((k) => k.hand === 'R').map((k) => k.x)
    expect(mic.x).toBe(Math.min(...rightXs))
  })
  it('places the right half to the right of the left half', () => {
    const l = bounds(KEYS.filter((k) => k.hand === 'L'))
    const r = bounds(KEYS.filter((k) => k.hand === 'R'))
    expect(r.x0 - l.x1).toBeCloseTo(34)
  })
})
