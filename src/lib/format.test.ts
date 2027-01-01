import { describe, expect, it } from 'vitest'
import { batteryTone, hardwareName, rssiBars } from './format'

describe('format', () => {
  it('maps RSSI to bars', () => {
    expect(rssiBars(0)).toBe(0)
    expect(rssiBars(-40)).toBe(4)
    expect(rssiBars(-60)).toBe(3)
    expect(rssiBars(-70)).toBe(2)
    expect(rssiBars(-90)).toBe(1)
  })
  it('colours the battery by level', () => {
    expect(batteryTone(null)).toContain('muted')
    expect(batteryTone(5)).toContain('destructive')
    expect(batteryTone(20)).toContain('warn')
    expect(batteryTone(80)).toContain('ok')
  })
  it('names hardware without exposing component models', () => {
    expect(hardwareName(4)).toBe('AXIS-57 dongle')
    expect(hardwareName(16)).toBe('AXIS-57')
    expect(hardwareName(17)).toBe('AXIS-57')
    for (const hw of [1, 2, 3, 4, 16, 17, 18, 19]) {
      expect(hardwareName(hw) ?? '').not.toMatch(/nrf|52833|52840|pro micro/i)
    }
    expect(hardwareName(99)).toBeNull()
  })
})
