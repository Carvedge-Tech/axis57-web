import { describe, expect, it } from 'vitest'
import { APP_START, DONGLE_FAMILY, familyOfHw, KEYBOARD_FAMILY, makeUf2, parseUf2 } from './uf2'
import { Hw } from '@/protocol/constants'

describe('UF2 check', () => {
  it('accepts a keyboard-half application image', () => {
    const r = parseUf2(makeUf2(10))
    expect(r).toEqual({
      ok: true,
      info: { blocks: 10, family: KEYBOARD_FAMILY, start: APP_START, end: APP_START + 2560, bytes: 2560 },
    })
  })
  it('rejects wrong files', () => {
    expect(parseUf2(new Uint8Array())).toEqual({ ok: false, problem: 'empty' })
    expect(parseUf2(new Uint8Array(100))).toEqual({ ok: false, problem: 'size' })
    expect(parseUf2(new Uint8Array(512))).toEqual({ ok: false, problem: 'magic' })
    const f = makeUf2(2)
    new DataView(f.buffer).setUint32(28, 0x68ed2b88, true) // unknown board family
    expect(parseUf2(f)).toEqual({ ok: false, problem: 'family' })
    const s = makeUf2(3)
    new DataView(s.buffer).setUint32(512 + 20, 5, true)
    expect(parseUf2(s)).toEqual({ ok: false, problem: 'sequence' })
    expect(parseUf2(makeUf2(2, 0x0))).toEqual({ ok: false, problem: 'address' }) // would erase the MBR
    expect(parseUf2(makeUf2(2, 0xf4000))).toEqual({ ok: false, problem: 'address' }) // bootloader
  })
})

describe('UF2 board families', () => {
  it('accepts dongle images only inside the dongle application range', () => {
    expect(parseUf2(makeUf2(4, 0x1000, DONGLE_FAMILY))).toMatchObject({
      ok: true,
      info: { family: DONGLE_FAMILY },
    })
    expect(parseUf2(makeUf2(2, 0x74000, DONGLE_FAMILY))).toEqual({ ok: false, problem: 'address' })
    expect(parseUf2(makeUf2(2, 0x1000))).toEqual({ ok: false, problem: 'address' })
  })

  it('checks the board family', () => {
    const dongle = makeUf2(2, 0x1000, DONGLE_FAMILY)
    const half = makeUf2(2)
    expect(parseUf2(dongle, familyOfHw(Hw.DONGLE)).ok).toBe(true)
    expect(parseUf2(dongle, familyOfHw(Hw.LEFT))).toEqual({ ok: false, problem: 'chip' })
    expect(parseUf2(half, familyOfHw(Hw.DONGLE))).toEqual({ ok: false, problem: 'chip' })
    expect(parseUf2(half, familyOfHw(Hw.LEFT)).ok).toBe(true)
  })

  it('rejects mixed families', () => {
    const a = makeUf2(2, 0x26000)
    new DataView(a.buffer).setUint32(512 + 28, DONGLE_FAMILY, true)
    expect(parseUf2(a)).toEqual({ ok: false, problem: 'family' })
  })
})
