import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@/protocol/settings'
import { BindingType } from '@/protocol/constants'
import { configCrc, crc32, serialize, BLOB_LEN, BLOB_V1_LEN } from './blob'
import { DEFAULT_KEYMAP } from './default-keymap'

// axis57-fw tests/user_cfg: DEFAULT_CFG_CRC. Same blob, same bytes.
const FIRMWARE_DEFAULT_CRC = 0x2e570da5

describe('default configuration', () => {
  it('CRC-32 is the IEEE one', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })
  it('equals the firmware defaults (settings + keymap)', () => {
    expect(serialize(DEFAULT_SETTINGS, DEFAULT_KEYMAP)).toHaveLength(BLOB_LEN)
    expect(configCrc(DEFAULT_SETTINGS, DEFAULT_KEYMAP).toString(16)).toBe(FIRMWARE_DEFAULT_CRC.toString(16))
  })
  it('keeps the format-1 CRC for firmware that reports only settings 1..8', () => {
    const old = Object.fromEntries(Object.entries(DEFAULT_SETTINGS).filter(([id]) => Number(id) <= 8))
    const blob = serialize(old, DEFAULT_KEYMAP)
    expect(blob).toHaveLength(BLOB_V1_LEN)
    expect(blob[4]).toBe(1)
    expect(blob[7]).toBe(8)
    expect(configCrc(old, DEFAULT_KEYMAP)).toBe(0xaa6ff5ae)
  })
  it('has the mic key and layer keys where the rules expect them', () => {
    expect(DEFAULT_KEYMAP[0][59].type).toBe(BindingType.MIC)
    expect(DEFAULT_KEYMAP[0][26]).toEqual({ type: BindingType.MO, p1: 2, p2: 0 })
    expect(DEFAULT_KEYMAP[0][56]).toEqual({ type: BindingType.MO, p1: 1, p2: 0 })
    for (const p of [24, 29, 54]) for (const l of DEFAULT_KEYMAP) expect(l[p].type).toBe(BindingType.NONE)
  })
})
