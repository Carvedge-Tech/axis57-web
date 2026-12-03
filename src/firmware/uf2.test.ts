import { describe, expect, it } from 'vitest'
import { APP_START, familyOfHw, makeUf2, NRF52833_FAMILY, parseUf2 } from './uf2'
import { Hw } from '@/protocol/constants'

describe('UF2 check', () => {
  it('accepts an nRF52840 application image', () => {
    const r = parseUf2(makeUf2(10))
    expect(r).toEqual({
      ok: true,
      info: { blocks: 10, family: 0xada52840, start: APP_START, end: APP_START + 2560, bytes: 2560 },
    })
  })
  it('rejects wrong files', () => {
    expect(parseUf2(new Uint8Array())).toEqual({ ok: false, problem: 'empty' })
    expect(parseUf2(new Uint8Array(100))).toEqual({ ok: false, problem: 'size' })
    expect(parseUf2(new Uint8Array(512))).toEqual({ ok: false, problem: 'magic' })
    const f = makeUf2(2)
    new DataView(f.buffer).setUint32(28, 0x68ed2b88, true) // SAMD21
    expect(parseUf2(f)).toEqual({ ok: false, problem: 'family' })
    const s = makeUf2(3)
    new DataView(s.buffer).setUint32(512 + 20, 5, true)
    expect(parseUf2(s)).toEqual({ ok: false, problem: 'sequence' })
    expect(parseUf2(makeUf2(2, 0x0))).toEqual({ ok: false, problem: 'address' }) // would erase the MBR
    expect(parseUf2(makeUf2(2, 0xf4000))).toEqual({ ok: false, problem: 'address' }) // bootloader
  })
})

describe('UF2 chips', () => {
  it('accepts nRF52833 dongle images at 0x1000, not 52840 addresses', () => {
    expect(parseUf2(makeUf2(4, 0x1000, NRF52833_FAMILY))).toMatchObject({
      ok: true,
      info: { family: NRF52833_FAMILY },
    })
    expect(parseUf2(makeUf2(2, 0x74000, NRF52833_FAMILY))).toEqual({ ok: false, problem: 'address' })
    expect(parseUf2(makeUf2(2, 0x1000))).toEqual({ ok: false, problem: 'address' }) // 52840: SoftDevice area
  })

  it('checks the board chip', () => {
    const f33 = makeUf2(2, 0x1000, NRF52833_FAMILY)
    const f40 = makeUf2(2)
    expect(parseUf2(f33, familyOfHw(Hw.DONGLE833)).ok).toBe(true)
    expect(parseUf2(f33, familyOfHw(Hw.DONGLE))).toEqual({ ok: false, problem: 'chip' })
    expect(parseUf2(f40, familyOfHw(Hw.DONGLE833))).toEqual({ ok: false, problem: 'chip' })
    expect(parseUf2(f40, familyOfHw(Hw.LEFT)).ok).toBe(true)
  })

  it('rejects mixed families', () => {
    const a = makeUf2(2, 0x26000)
    new DataView(a.buffer).setUint32(512 + 28, NRF52833_FAMILY, true)
    expect(parseUf2(a)).toEqual({ ok: false, problem: 'family' })
  })
})
