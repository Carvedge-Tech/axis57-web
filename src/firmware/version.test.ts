import { describe, expect, it } from 'vitest'
import { compareVersions, parseVersion, updateState } from './version'

describe('firmware versions', () => {
  it('parses git describe output', () => {
    expect(parseVersion('v0.2.0')).toMatchObject({ major: 0, minor: 2, patch: 0, commits: 0, dirty: false })
    expect(parseVersion('v1.10.3-4-gabc1234-dirty')).toMatchObject({
      minor: 10,
      patch: 3,
      commits: 4,
      dirty: true,
    })
    expect(parseVersion('v0.2.0-rc1')).toMatchObject({ pre: 'rc1' })
    expect(parseVersion('v0.2.0-rc1+dirty')).toMatchObject({ pre: 'rc1' })
    expect(parseVersion('dev')).toBeNull()
    expect(parseVersion('')).toBeNull()
  })
  it('orders versions', () => {
    expect(compareVersions('v0.1.0', 'v0.2.0')).toBeLessThan(0)
    expect(compareVersions('v0.10.0', 'v0.9.9')).toBeGreaterThan(0)
    expect(compareVersions('v0.2.0', 'v0.2.0')).toBe(0)
    expect(compareVersions('v0.2.0-rc1', 'v0.2.0')).toBeLessThan(0)
    expect(compareVersions('v0.2.0-3-gabcdef0', 'v0.2.0')).toBeGreaterThan(0)
    expect(compareVersions('dev', 'v0.2.0')).toBeNull()
  })
  it('treats the per-board recommendation as a minimum and preserves newer firmware', () => {
    const state = (v: string) => updateState(v, 'v0.4.6', 'v0.4.0')
    expect(state('v0.3.9')).toBe('update')
    expect(state('v0.4.0')).toBe('optional')
    expect(state('v0.4.5')).toBe('optional')
    expect(state('v0.4.6')).toBe('current')
    expect(state('v0.4.7')).toBe('newer')
    expect(state('dev')).toBe('unknown')
    expect(updateState('v0.4.5', 'v0.4.6')).toBe('update')
  })
  it('only calls the latest release current, even when the board recommendation did not change', () => {
    for (const minimum of ['v0.5.2', 'v0.4.6']) {
      expect(updateState(minimum, 'v0.5.5', minimum)).toBe('optional')
      expect(updateState('v0.5.4', 'v0.5.5', minimum)).toBe('optional')
      expect(updateState('v0.5.5', 'v0.5.5', minimum)).toBe('current')
    }
    expect(updateState('v0.5.1', 'v0.5.5', 'v0.5.2')).toBe('update')
    expect(updateState('v0.5.5-rc1', 'v0.5.5', 'v0.5.2')).toBe('optional')
    expect(updateState('v0.5.4', 'v0.5.5', 'v0.5.5')).toBe('update')
    expect(updateState('v0.5.4', null, 'v0.5.2')).toBe('unknown')
  })
  it('says whether to update', () => {
    expect(updateState('v0.1.0', 'v0.2.0')).toBe('update')
    expect(updateState('v0.2.0', 'v0.2.0')).toBe('current')
    expect(updateState('v0.3.0', 'v0.2.0')).toBe('newer')
    expect(updateState('dev', 'v0.2.0')).toBe('unknown')
    expect(updateState(null, 'v0.2.0')).toBe('unknown')
  })
})
