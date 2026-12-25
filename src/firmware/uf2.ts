/**
 * UF2 files (https://github.com/microsoft/uf2): 512-byte blocks the
 * bootloader's USB drive accepts. Checked before writing so firmware for a
 * different AXIS-57 board, or a damaged download, never reaches the drive.
 */
import { Hw } from '@/protocol/constants'

export const UF2_BLOCK = 512
const MAGIC0 = 0x0a324655
const MAGIC1 = 0x9e5d5157
const MAGIC_END = 0x0ab16f30
const FLAG_FAMILY = 0x00002000
export const KEYBOARD_FAMILY = 2913282112
export const DONGLE_FAMILY = 1646171002

/** Writable application ranges for the two AXIS-57 board families. */
const FAMILY_RANGES: Record<number, { start: number; end: number }> = {
  [KEYBOARD_FAMILY]: { start: 0x26000, end: 0xac000 },
  [DONGLE_FAMILY]: { start: 0x1000, end: 0x6c000 },
}

export interface Uf2Info {
  blocks: number
  family: number | null
  start: number // lowest target address
  end: number // one past the highest
  bytes: number // payload bytes
}

export type Uf2Problem = 'empty' | 'size' | 'magic' | 'family' | 'chip' | 'sequence' | 'address'

/** Lowest application address of keyboard-half images. */
export const APP_START = FAMILY_RANGES[KEYBOARD_FAMILY].start
/** The factory page immediately follows the application. */
export const FACTORY_START = FAMILY_RANGES[KEYBOARD_FAMILY].end

/** UF2 family expected for a board, by protocol hardware id. */
export function familyOfHw(hw: number): number {
  return hw === Hw.DONGLE ? DONGLE_FAMILY : KEYBOARD_FAMILY
}

/**
 * Check a UF2 file. @p expect is the expected board family, or undefined when
 * the board is unknown and either AXIS-57 family is accepted.
 */
export function parseUf2(
  data: Uint8Array,
  expect?: number,
): { ok: true; info: Uf2Info } | { ok: false; problem: Uf2Problem } {
  if (data.length === 0) return { ok: false, problem: 'empty' }
  if (data.length % UF2_BLOCK !== 0) return { ok: false, problem: 'size' }
  const v = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const n = data.length / UF2_BLOCK
  let family: number | null = null
  let start = Infinity
  let end = 0
  let bytes = 0
  for (let i = 0; i < n; i++) {
    const o = i * UF2_BLOCK
    if (
      v.getUint32(o, true) !== MAGIC0 ||
      v.getUint32(o + 4, true) !== MAGIC1 ||
      v.getUint32(o + 508, true) !== MAGIC_END
    )
      return { ok: false, problem: 'magic' }
    const flags = v.getUint32(o + 8, true)
    const addr = v.getUint32(o + 12, true)
    const size = v.getUint32(o + 16, true)
    const no = v.getUint32(o + 20, true)
    const total = v.getUint32(o + 24, true)
    const fam = flags & FLAG_FAMILY ? v.getUint32(o + 28, true) : null
    if (no !== i || total !== n) return { ok: false, problem: 'sequence' }
    const range = fam === null ? undefined : FAMILY_RANGES[fam]
    if (!range || (family !== null && fam !== family)) return { ok: false, problem: 'family' }
    if (expect !== undefined && fam !== expect) return { ok: false, problem: 'chip' }
    family = fam
    if (!size || size > 476 || addr < range.start || addr + size > range.end)
      return { ok: false, problem: 'address' }
    start = Math.min(start, addr)
    end = Math.max(end, addr + size)
    bytes += size
  }
  return { ok: true, info: { blocks: n, family, start, end, bytes } }
}

/** A valid UF2 for tests and the demo. */
export function makeUf2(n: number, start = APP_START, family = KEYBOARD_FAMILY): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(n * UF2_BLOCK)
  const v = new DataView(out.buffer)
  for (let i = 0; i < n; i++) {
    const o = i * UF2_BLOCK
    v.setUint32(o, MAGIC0, true)
    v.setUint32(o + 4, MAGIC1, true)
    v.setUint32(o + 8, FLAG_FAMILY, true)
    v.setUint32(o + 12, start + 256 * i, true)
    v.setUint32(o + 16, 256, true)
    v.setUint32(o + 20, i, true)
    v.setUint32(o + 24, n, true)
    v.setUint32(o + 28, family, true)
    v.setUint32(o + 508, MAGIC_END, true)
  }
  return out
}
