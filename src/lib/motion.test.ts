import { describe, expect, it } from 'vitest'
import { SWEEP_S, sweepDelay } from './motion'

describe('sweepDelay', () => {
  it('starts at the left edge and ends at the sweep time on the right edge', () => {
    expect(sweepDelay(10, 10, 100)).toBe(0)
    expect(sweepDelay(110, 10, 100)).toBeCloseTo(SWEEP_S)
  })

  it('grows from left to right and stays inside the range', () => {
    const d = [0, 25, 50, 75, 100].map((x) => sweepDelay(x, 0, 100))
    for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThan(d[i - 1])
    expect(sweepDelay(-5, 0, 100)).toBe(0)
    expect(sweepDelay(200, 0, 100)).toBeCloseTo(SWEEP_S)
  })

  it('scales to another total time', () => {
    expect(sweepDelay(50, 0, 100, 0.2)).toBeCloseTo(0.1)
    expect(sweepDelay(5, 0, 0)).toBe(0)
  })
})
