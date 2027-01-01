import { DeviceError } from './client'
import { reportedVersion, type DeviceStore } from './store'
import { Link, Target } from '@/protocol/constants'

/** v1, little endian. The counters reset on every left-controller boot. */
export function parseDiagnostics(bytes: Uint8Array) {
  if (bytes.length < 53 || bytes[0] !== 1 || bytes[52] > 2)
    throw new DeviceError('GET_DIAGNOSTICS', 'BAD_VERSION')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (offset: number) => view.getUint16(offset, true)
  const u32 = (offset: number) => view.getUint32(offset, true)
  const signal = (offset: number) => (view.getInt8(offset) === -128 ? null : view.getInt8(offset))
  return {
    format: bytes[0],
    saveFlags: bytes[1],
    faults: bytes[2],
    watchdog: !!bytes[3],
    uptimeSeconds: u32(4),
    resetCause: u32(8),
    localOverflows: u32(12),
    remoteOverflows: u32(16),
    hidOverflows: u32(20),
    failedReports: u32(24),
    maxWaitMs: u32(28),
    maxSubmitMs: u32(32),
    syncFailures: u32(36),
    supplyMv: u16(40) || null,
    intervalUs: u32(42) || null,
    latency: u32(42) ? u16(46) : null,
    links: bytes[48],
    hostRssi: signal(49),
    rightRssi: signal(50),
    dongleRssi: signal(51),
    policy: bytes[52],
  }
}

export async function snapshot(store: DeviceStore) {
  const client = store.device
  const stats = parseDiagnostics(await client.request('GET_DIAGNOSTICS', {}))
  const status = await client.request('GET_STATUS', {})
  if (store.device !== client || status.half[0].link !== Link.UP)
    throw new DeviceError('GET_STATUS', 'OFFLINE')
  const device = store.getSnapshot()
  // Whitelist export fields. No hardware IDs, slot names, key events or user bindings.
  return {
    capturedAt: new Date().toISOString(),
    demo: device.demo,
    firmware: {
      left: reportedVersion(device, Target.LEFT),
      right: reportedVersion(device, Target.RIGHT),
      dongle: reportedVersion(device, Target.DONGLE),
    },
    channel: status.channel,
    slot: status.slot,
    via: status.via,
    batteryPct: status.half.map((h) => (h.link === Link.UP && h.battery <= 100 ? h.battery : null)),
    rightSync: status.half[1].sync,
    ...stats,
  }
}
export type Snapshot = Awaited<ReturnType<typeof snapshot>>
