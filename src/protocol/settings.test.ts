import { describe, expect, it } from 'vitest'
import vectors from './__fixtures__/cfg_vectors.json'
import { DEFAULT_SETTINGS, SETTINGS, settingValid } from './settings'

describe('settings', () => {
  it('defaults match the firmware (GET_SETTINGS vector = defaults)', () => {
    const v = vectors.responses.find((r) => r.name === 'settings')!
    const fw = Object.fromEntries(
      (v.payload as { settings: { id: number; value: number }[] }).settings.map((s) => [s.id, s.value]),
    )
    expect(DEFAULT_SETTINGS).toEqual(fw)
  })
  it('checks ranges like the firmware', () => {
    expect(settingValid(1, 199)).toBe(false)
    expect(settingValid(1, 200)).toBe(true)
    expect(settingValid(7, 0)).toBe(true)
    expect(settingValid(7, 241)).toBe(false)
    expect(settingValid(8, 0)).toBe(false)
    expect(settingValid(4, 0)).toBe(true)
    expect(settingValid(4, 0x0502)).toBe(false)
    expect(settingValid(4, 0x0f6b)).toBe(true)
    expect(settingValid(9, 1)).toBe(true)
    expect(settingValid(9, 2)).toBe(false)
    expect(settingValid(10, 2)).toBe(true)
    expect(settingValid(10, 3)).toBe(false)
    expect(settingValid(11, 0xffff)).toBe(true)
    expect(settingValid(13, 999)).toBe(false)
    expect(settingValid(13, 20000)).toBe(true)
    expect(settingValid(14, 99)).toBe(false)
    expect(settingValid(14, 5000)).toBe(true)
    expect(settingValid(15, 1)).toBe(false)
    expect(SETTINGS).toHaveLength(14)
  })
})
