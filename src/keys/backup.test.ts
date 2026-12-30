import { recoveryFor } from './recovery'
import { StatusFlag } from '@/protocol/constants'

import { expect, it, vi } from 'vitest'
import { DeviceStore } from '@/device/store'
import { dirtyCount, keymapEditor } from './editor'
import { readBackup, DraftPending, RestoreChanged } from './backup'

it('round trips both banks, settings and radio policy without pairing data', async () => {
  const s = new DeviceStore(null)
  await s.connectDemo({ latency: 0 })
  try {
    const b = await readBackup(s)
    const x = JSON.parse(b.text)
    expect(Object.keys(x)).toEqual(['format', 'version', 'pc', 'mac', 'settings', 'policy'])
    x.pc.layers[0][12] = [2, 0, 4]
    x.mac.layers[0][12] = [2, 0, 5]
    x.settings[8] = 43
    x.policy = 1
    const plan = b.plan(JSON.stringify(x))
    expect(plan.counts.pc).toBe(1)
    await plan.apply()
    expect(s.mock!.settings[8]).toBe(43)
    expect(s.mock!.keymap[0][12].p2).toBe(4)
    expect(s.mock!.macMap[0][12].p2).toBe(5)
    await (await readBackup(s)).plan(b.text).apply()
    expect((await readBackup(s)).text).toBe(b.text)
  } finally {
    await s.disconnect()
  }
})
it('rejects invalid settings, malformed layouts and pending edits', async () => {
  const s = new DeviceStore(null)
  await s.connectDemo({ latency: 0 })
  try {
    const b = await readBackup(s)
    const x = JSON.parse(b.text)
    x.mac.layers[0][12] = [2, 256, 0]
    expect(() => b.plan(JSON.stringify(x))).toThrow()
    x.mac.layers[3] = []
    expect(() => b.plan(JSON.stringify(x))).toThrow()
    expect(() => b.plan(JSON.stringify({ ...JSON.parse(b.text), settings: { 8: 200 } }))).toThrow()
    keymapEditor(s, true).edit(0, 12, { type: 2, p1: 0, p2: 5 })
    await expect(readBackup(s)).rejects.toBeInstanceOf(DraftPending)
  } finally {
    await s.disconnect()
  }
})

async function setupRestore() {
  const store = new DeviceStore(null)
  await store.connectDemo({ latency: 0 })
  const backup = await readBackup(store)
  const next = JSON.parse(backup.text)
  next.pc.layers[0][12] = [2, 0, 4]
  next.mac.layers[0][12] = [2, 0, 5]
  next.settings[8] = 43
  next.policy = 1
  const target = JSON.stringify(next)
  return { store, mock: store.mock!, original: backup.text, target, plan: backup.plan(target) }
}

it.each(['target', 'original'] as const)(
  'can recover the %s after a partial restore without replaying committed keys',
  async (action) => {
    const { store, mock, original, target, plan } = await setupRestore()
    try {
      mock.failNext = { cmd: 'SET_SETTING', status: 'BAD_ARG' }
      await expect(plan.apply()).rejects.toMatchObject({ status: 'BAD_ARG' })
      expect(mock.keymap[0][12].p2).toBe(4)
      expect(mock.macMap[0][12].p2).toBe(5)
      const pending = recoveryFor(store)!.pending!
      expect(pending).toEqual({ original, target })
      const start = mock.log.length
      const retry = (await readBackup(store)).plan(pending[action])
      expect(retry.counts.pc).toBe(action === 'target' ? 0 : 1)
      expect(retry.counts.mac).toBe(action === 'target' ? 0 : 1)
      await retry.apply()
      expect(mock.log.slice(start).filter((l) => l.cmd === 'KEYMAP_COMMIT')).toHaveLength(
        action === 'target' ? 0 : 2,
      )
      expect((await readBackup(store)).text).toBe(pending[action])
      expect(recoveryFor(store)!.pending).toBeNull()
    } finally {
      await store.disconnect()
    }
  },
)

it('preserves the first original on a failed rollback and never leaves an imported draft', async () => {
  const { store, mock, original, target, plan } = await setupRestore()
  try {
    mock.failNext = { cmd: 'SET_RADIO_POLICY', status: 'BAD_ARG' }
    await expect(plan.apply()).rejects.toThrow()
    mock.failNext = { cmd: 'KEYMAP_COMMIT', status: 'LOCKED' }
    await expect((await readBackup(store)).plan(original).apply()).rejects.toThrow()
    expect(recoveryFor(store)?.pending).toEqual({ original, target })
    expect(mock.staging).toBeNull()
    expect(dirtyCount(keymapEditor(store).getSnapshot())).toBe(0)
    await (await readBackup(store)).plan(original).apply()
    expect((await readBackup(store)).text).toBe(original)
  } finally {
    await store.disconnect()
  }
})

it('detects a stale confirmation, an open staging bank and a changed left device before writing', async () => {
  const { store, mock, plan } = await setupRestore()
  try {
    const before = mock.settings[8]
    mock.settings[8] = 72
    await expect(plan.apply()).rejects.toBeInstanceOf(RestoreChanged)
    mock.settings[8] = before
    mock.flags |= StatusFlag.KM_DIRTY
    await expect(plan.apply()).rejects.toMatchObject({ status: 'BUSY' })
    mock.flags &= ~StatusFlag.KM_DIRTY
    mock.halves[0].info!.device_id = 'aaaa111122223333'
    await expect(plan.apply()).rejects.toBeInstanceOf(RestoreChanged)
    expect(mock.log.some((l) => /KEYMAP_WRITE|SET_SETTING|SET_RADIO_POLICY/.test(l.cmd))).toBe(false)
    expect(recoveryFor(store)?.pending).toBeNull()
  } finally {
    await store.disconnect()
  }
})

it('keeps a recovery record across a disconnect after commit, without writing on reconnect', async () => {
  const { store, mock, plan, original, target } = await setupRestore()
  try {
    const confirm = store.confirmSave.bind(store)
    vi.spyOn(store, 'confirmSave').mockImplementation(async (client, crc) => {
      if (crc !== undefined) await store.disconnect()
      return confirm(client, crc)
    })
    await expect(plan.apply()).rejects.toThrow()
    expect(mock.keymap[0][12].p2).toBe(4)
    expect(mock.macMap[0][12].p2).not.toBe(5)
    expect(recoveryFor(store)).toBeNull()
    await store.connectDemo({ latency: 0 })
    expect(recoveryFor(store)?.pending).toEqual({ original, target })
    expect(store.mock!.log.some((l) => l.cmd === 'KEYMAP_WRITE')).toBe(false)
    expect(dirtyCount(keymapEditor(store).getSnapshot())).toBe(0)
    await expect(plan.apply()).rejects.toBeInstanceOf(RestoreChanged)
    store.mock!.halves[0].info!.device_id = 'aaaa111122223333'
    await store.refreshInfo(1)
    expect(recoveryFor(store)?.pending).toBeNull()
  } finally {
    await store.disconnect()
  }
})

it('keeps recovery available when the device acknowledges a setting without applying it', async () => {
  const { store, mock, original, target, plan } = await setupRestore()
  try {
    const confirm = store.confirmSave.bind(store)
    vi.spyOn(store, 'confirmSave').mockImplementation(async (client, crc) => {
      await confirm(client, crc)
      if (mock.settings[8] === 43) mock.settings[8] = 21
    })
    await expect(plan.apply()).rejects.toThrow('Verification failed')
    expect(recoveryFor(store)?.pending).toEqual({ original, target })
  } finally {
    await store.disconnect()
  }
})

it('restores the record on tab refresh only for the same left ID and clears it after dismissal', async () => {
  const store = new DeviceStore(null)
  await store.connectDemo({ latency: 0 })
  const snapshot = { ...store.getSnapshot(), demo: false }
  const refreshed = () => {
    const fresh = new DeviceStore(null)
    vi.spyOn(fresh, 'getSnapshot').mockReturnValue(snapshot)
    return recoveryFor(fresh)!
  }
  const pending = { original: 'previous', target: 'new' }
  try {
    refreshed().save(pending)
    expect(refreshed().pending).toEqual(pending)
    expect(recoveryFor(store)?.pending).toBeNull()
    refreshed().save(null)
    expect(refreshed().pending).toBeNull()
  } finally {
    refreshed().save(null)
    await store.disconnect()
  }
})
