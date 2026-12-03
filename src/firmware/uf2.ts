/**
 * UF2 files (https://github.com/microsoft/uf2): 512-byte blocks the
 * bootloader's USB drive accepts. Checked before writing so a wrong file
 * (another chip family, a damaged download) never reaches the drive.
 */
import { Hw } from '@/protocol/constants'

export const UF2_BLOCK = 512
const MAGIC0 = 0x0a324655
const MAGIC1 = 0x9e5d5157
const MAGIC_END = 0x0ab16f30
const FLAG_FAMILY = 0x00002000
export const NRF52840_FAMILY = 0xada52840
export const NRF52833_FAMILY = 0x621e937a

/**
 * Application area per chip (UF2 family): above the bootloader's MBR /
 * SoftDevice area, below the bootloader. nRF52840 boards: Adafruit
 * bootloader with the SoftDevice area (app at 0x26000). nRF52833 dongle:
 * without SoftDevice (app at 0x1000, boards/axis57/axis57_dongle833).
 */
export const CHIPS: Record<number, { name: string; start: number; end: number }> = {
  [NRF52840_FAMILY]: { name: 'nRF52840', start: 0x26000, end: 0xf4000 },
  [NRF52833_FAMILY]: { name: 'nRF52833', start: 0x1000, end: 0x74000 },
}

export interface Uf2Info {
  blocks: number
  family: number | null
  start: number // lowest target address
  end: number // one past the highest
  bytes: number // payload bytes
}

/** family: not an axis57 chip; chip: another chip than the board's. */
export type Uf2Problem = 'empty' | 'size' | 'magic' | 'family' | 'chip' | 'sequence' | 'address'

/** Lowest application address of the nRF52840 images. */
export const APP_START = CHIPS[NRF52840_FAMILY].start
/** Bootloader starts here on the nRF52840 UF2 bootloader: never overwrite it. */
export const BOOTLOADER_START = CHIPS[NRF52840_FAMILY].end

/** UF2 family of a board's chip (by its hardware id). */
export function familyOfHw(hw: number): number {
  return hw === Hw.DONGLE833 ? NRF52833_FAMILY : NRF52840_FAMILY
}

/**
 * Check a UF2 file. @p expect: the board's chip family (familyOfHw), or
 * undefined when the board is unknown (any axis57 chip).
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
    const chip = fam === null ? undefined : CHIPS[fam]
    if (!chip || (family !== null && fam !== family)) return { ok: false, problem: 'family' }
    if (expect !== undefined && fam !== expect) return { ok: false, problem: 'chip' }
    family = fam
    if (size > 476 || addr < chip.start || addr + size > chip.end) return { ok: false, problem: 'address' }
    start = Math.min(start, addr)
    end = Math.max(end, addr + size)
    bytes += size
  }
  return { ok: true, info: { blocks: n, family, start, end, bytes } }
}

/** A valid UF2 for tests and the demo: @p n blocks of application data. */
export function makeUf2(n: number, start = APP_START, family = NRF52840_FAMILY): Uint8Array {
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
