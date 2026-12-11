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
  it('names hardware', () => {
    expect(hardwareName(1)).toBe('AXIS-57 dongle')
    expect(hardwareName(99)).toBeNull()
  })
})
