import { describe, expect, it } from 'vitest'
import vectors from '@/protocol/__fixtures__/cfg_vectors.json'
import { EXISTS_MASK, lockReason, lockedMask } from './rules'

describe('rules', () => {
  it('match the firmware masks (GET_LOCKS vector for SYS)', () => {
    const v = vectors.responses.find((r) => r.name === 'locks')!.payload as { exists: string; locked: string }
    expect(EXISTS_MASK).toBe(BigInt(`0x${v.exists}`))
    expect(lockedMask(2)).toBe(BigInt(`0x${v.locked}`))
  })
  it('explains locks', () => {
    expect(lockReason(0, 26)).toBe('layer')
    expect(lockReason(1, 59)).toBe('mic')
    expect(lockReason(2, 1)).toBe('system')
    expect(lockReason(0, 1)).toBe('none')
    expect(lockReason(3, 12)).toBe('adj')
  })
})
