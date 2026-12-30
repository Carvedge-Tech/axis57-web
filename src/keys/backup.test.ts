import { expect, it } from 'vitest'
import { DeviceStore } from '@/device/store'
import { keymapEditor } from './editor'
import { readBackup, DraftPending } from './backup'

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
