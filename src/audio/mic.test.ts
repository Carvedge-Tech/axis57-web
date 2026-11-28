import { describe, expect, it } from 'vitest'
import { findAxisMic, meterPos, rms, toDb } from './mic'

const dev = (kind: MediaDeviceKind, label: string, deviceId = label) =>
  ({ kind, label, deviceId, groupId: '', toJSON: () => ({}) }) as MediaDeviceInfo

describe('mic helpers', () => {
  it('finds the keyboard microphone by label', () => {
    const list = [
      dev('audioinput', 'Built-in Microphone'),
      dev('audiooutput', 'axis57 Keyboard'),
      dev('audioinput', 'axis57 Keyboard Analog Mono'),
    ]
    expect(findAxisMic(list)?.label).toBe('axis57 Keyboard Analog Mono')
    expect(findAxisMic([dev('audioinput', '')])).toBeUndefined()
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
