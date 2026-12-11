import { describe, expect, it } from 'vitest'
import { SPOT_MAX_AGE_MS, flyFrom, rememberHalf, peekHalf } from './fly'

function el(left: number, top: number, w: number, h: number, offsetWidth: number) {
  return {
    offsetWidth,
    getBoundingClientRect: () => ({ left, top, width: w, height: h }),
  } as unknown as HTMLElement
}

describe('fly', () => {
  it('flies from the remembered centre, size and rotation', () => {
    rememberHalf('L', el(100, 50, 220, 160, 200), -7)
    const s = peekHalf('L', Date.now())!
    expect(s).toMatchObject({ cx: 210, cy: 130, width: 200, rotate: -7 })
    expect(flyFrom(s, { cx: 110, cy: 330, width: 100 })).toEqual({ x: 100, y: -200, scale: 2, rotate: -7 })
  })

  it('gives a spot only when it is fresh', () => {
    rememberHalf('R', el(0, 0, 10, 10, 10), 7)
    expect(peekHalf('R', Date.now())).not.toBeNull()
    expect(peekHalf('R', Date.now() + SPOT_MAX_AGE_MS + 1)).toBeNull()
    rememberHalf('R', el(0, 0, 10, 10, 10), 7)
    expect(peekHalf('R', null)).toBeNull()
  })

  it('ignores elements that are not laid out', () => {
    rememberHalf('L', el(5, 5, 10, 10, 10), 0)
    rememberHalf('L', el(0, 0, 0, 0, 0), 0)
    expect(peekHalf('L', Date.now())).toMatchObject({ cx: 10 })
  })
})
