import { describe, expect, it } from 'vitest'
import { findAxisMic, micTarget, meterPos, rms, toDb } from './mic'

const dev = (kind: MediaDeviceKind, label: string, deviceId = label) =>
  ({ kind, label, deviceId, groupId: '', toJSON: () => ({}) }) as MediaDeviceInfo

describe('mic helpers', () => {
  it('finds the keyboard microphone by label', () => {
    const list = [
      dev('audioinput', 'Built-in Microphone'),
      dev('audiooutput', 'axis57 Keyboard'),
      dev('audioinput', 'axis57 Keyboard Analog Mono'),
    ]
    expect(findAxisMic(list, 'axis57 Keyboard')?.label).toBe('axis57 Keyboard Analog Mono')
    expect(findAxisMic([dev('audioinput', '')], 'axis57 Keyboard')).toBeUndefined()
  })
  it('only selects the exact channel and skips changing system aliases', () => {
    const list = [
      dev('audioinput', 'axis57 Bluetooth'),
      dev('audioinput', 'Default - axis57 Wired', 'default'),
      dev('audioinput', 'axis57 Wired', 'communications'),
      dev('audioinput', 'axis57 Wired', ''),
      dev('audioinput', 'axis57 2x4G'),
      dev('audiooutput', 'axis57 2.4G'),
    ]
    expect(findAxisMic(list, 'axis57 2.4G')).toBeUndefined()
    expect(findAxisMic(list, 'axis57 Wired')).toBeUndefined()
    expect(findAxisMic(list, 'axis57 Bluetooth')).toBe(list[0])
    list.push(dev('audioinput', 'Microphone (2- AXIS57 2.4G)'))
    expect(findAxisMic(list, 'axis57 2.4G')).toBe(list.at(-1))
  })
  it('handles all active outputs including higher Bluetooth slots and unknown routes', () => {
    expect(micTarget({ channel: 4, slot: 1 })).toBe('axis57 Wired')
    expect(micTarget({ channel: 3, slot: 6 })).toBe('axis57 2.4G')
    expect(micTarget({ channel: 1, slot: 1 })).toBe('axis57 Bluetooth')
    expect(micTarget({ channel: 255, slot: 9 })).toBe('axis57 Bluetooth')
    expect(micTarget({ channel: 255, slot: 255 })).toBeNull()
    expect(micTarget({ channel: 254, slot: 2 })).toBeNull()
    expect(micTarget({ channel: null, slot: null })).toBe('axis57 Keyboard')
  })
  it('measures levels', () => {
    expect(rms(new Float32Array([0.5, -0.5]))).toBeCloseTo(0.5)
    expect(toDb(1)).toBe(0)
    expect(toDb(0)).toBe(-90)
    expect(toDb(0.1)).toBeCloseTo(-20)
    expect(meterPos(-60)).toBe(0)
    expect(meterPos(-30)).toBeCloseTo(0.5)
    expect(meterPos(6)).toBe(1)
  })
})
