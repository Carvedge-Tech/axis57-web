import { describe, expect, it } from 'vitest'
import { DeviceStore } from './store'
import { parseDiagnostics, snapshot } from './diagnostics'
describe('left controller diagnostics', () => {
  it('decodes an offset buffer with signed RSSI and a full-width timer', () => {
    const bytes = new Uint8Array(64).subarray(5, 58)
    bytes[0] = 1
    bytes.set([128, 208, 193, 2], 49)
    const d = new DataView(bytes.buffer, bytes.byteOffset)
    d.setUint32(4, 100000, true)
    d.setUint32(42, 15000, true)
    d.setUint16(46, 4, true)
    expect(parseDiagnostics(bytes)).toMatchObject({
      uptimeSeconds: 100000,
      intervalUs: 15000,
      latency: 4,
      hostRssi: null,
      rightRssi: -48,
      dongleRssi: -63,
      policy: 2,
    })
    expect(() => parseDiagnostics(bytes.subarray(0, 52))).toThrow()
    bytes[0] = 2
    expect(() => parseDiagnostics(bytes)).toThrow()
  })
  it('exports only selected fields and reports an old device without changing policy', async () => {
    const store = new DeviceStore(null)
    await store.connectDemo({ latency: 0 })
    const report = await snapshot(store)
    expect(report).toMatchObject({ demo: true, policy: 0, rightRssi: -48 })
    expect(JSON.stringify(report)).not.toContain(store.mock!.info.device_id)
    await store.connectDemo({ latency: 0, oldSettings: true })
    await expect(snapshot(store)).rejects.toMatchObject({ status: 'UNKNOWN_CMD' })
    expect(store.mock!.log.some((r) => r.cmd === 'SET_RADIO_POLICY')).toBe(false)
    await store.disconnect()
  })
})
