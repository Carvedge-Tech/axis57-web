/**
 * The configuration blob of axis57-fw lib/user_cfg: same bytes and CRC-32,
 * so the page can compute the CRC a configuration will have. Current firmware
 * uses format 2; an eight-setting device still uses format 1.
 */
import type { Binding } from '@/protocol/codec'
import { SETTINGS, type SettingValues } from '@/protocol/settings'

export const BLOB_LEN = 1000
export const BLOB_V1_LEN = 988
const V1_SETTINGS = 8
const MAGIC = 0x43373541 // "A57C"

const TABLE = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[i] = c >>> 0
  }
  return t
})()

/** CRC-32 (IEEE 802.3), as Zephyr's crc32_ieee(). */
export function crc32(d: Uint8Array): number {
  let c = 0xffffffff
  for (const b of d) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

export function serialize(settings: SettingValues, map: Binding[][]): Uint8Array {
  const current = SETTINGS.every((s) => settings[s.id] !== undefined)
  const meta = current ? SETTINGS : SETTINGS.slice(0, V1_SETTINGS)
  if (!meta.every((s) => settings[s.id] !== undefined)) throw new Error('incomplete settings')
  const out = new Uint8Array(current ? BLOB_LEN : BLOB_V1_LEN)
  const v = new DataView(out.buffer)
  v.setUint32(0, MAGIC, true)
  out.set([current ? 2 : 1, map.length, 60, meta.length], 4)
  meta.forEach((s, i) => v.setUint16(8 + 2 * i, settings[s.id], true))
  let o = 8 + 2 * meta.length
  for (const [layer, row] of map.entries()) {
    for (const [pos, binding] of row.entries()) {
      // Locked former dongle boot position keeps its v1/v2 wire bytes for older right halves.
      const b = layer === 3 && pos === 31 && binding.type === 0 ? { type: 10, p1: 3, p2: 1 } : binding
      out[o] = b.type
      out[o + 1] = b.p1
      v.setUint16(o + 2, b.p2, true)
      o += 4
    }
  }
  v.setUint32(o, crc32(out.subarray(0, o)), true)
  return out
}

export function configCrc(settings: SettingValues, map: Binding[][]): number {
  const b = serialize(settings, map)
  return new DataView(b.buffer).getUint32(b.length - 4, true)
}
