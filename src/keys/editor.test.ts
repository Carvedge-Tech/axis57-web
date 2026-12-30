import { describe, expect, it, vi } from 'vitest'
import { DeviceStore } from '@/device/store'
import { BindingType as T, StatusFlag } from '@/protocol/constants'
import { DEFAULT_KEYMAP } from './default-keymap'
import { dirtyCount, keymapEditor } from './editor'

async function setup() {
  const store = new DeviceStore(null)
  await store.connectDemo({ latency: 0 })
  const ed = keymapEditor(store)
  await ed.load()
  return { store, ed, mock: store.mock! }
}

const ctl = { type: T.KEY, p1: 0, p2: 0xe0 }

describe('keymap editor', () => {
  it('masks only the obsolete dongle boot key on legacy firmware', async () => {
    const { store, ed, mock } = await setup()
    mock.keymap[3][31] = { type: T.HOLD_ACT, p1: 3, p2: 1 }
    await ed.reread()
    expect(ed.getSnapshot().draft?.[3][31].type).toBe(T.NONE)
    expect(ed.getSnapshot().draft?.[3].filter((b) => b.type === T.HOLD_ACT && b.p1 === 3)).toHaveLength(2)
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
    await store.disconnect()
  })
  it('rereads all layers of only the current bank without writing or replaying the draft', async () => {
    const { store, ed, mock } = await setup()
    const mac = keymapEditor(store, true)
    await mac.load()
    mac.edit(0, 12, ctl)
    ed.edit(0, 12, ctl)
    mock.keymap[2][45] = ctl
    const request = vi.spyOn(store.device, 'request')
    expect(await ed.reread()).toBe(true)
    expect(request.mock.calls.every(([name]) => name === 'KEYMAP_READ')).toBe(true)
    expect(ed.getSnapshot().draft).toEqual(mock.keymap)
    expect(ed.getSnapshot().undo).toHaveLength(0)
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
    expect(dirtyCount(mac.getSnapshot())).toBe(1)
    await store.disconnect()
  })
  it('keeps the draft and undo history if reading a chunk fails', async () => {
    const { store, ed } = await setup()
    ed.edit(0, 12, ctl)
    const before = ed.getSnapshot()
    vi.spyOn(store.device, 'request').mockRejectedValueOnce(new Error('interrupted'))
    await expect(ed.reread()).rejects.toMatchObject({ status: 'TIMEOUT' })
    expect(ed.getSnapshot()).toMatchObject({ status: 'ready', draft: before.draft, undo: before.undo })
    await store.disconnect()
  })
  it('saves and resets the Mac bank without touching the PC bank or its draft', async () => {
    const { ed, store, mock } = await setup()
    const mac = keymapEditor(store, true)
    await mac.load()
    const initial = structuredClone(mock.macMap)
    expect(initial).not.toEqual(mock.keymap)
    ed.edit(0, 12, { type: T.KEY, p1: 0, p2: 29 })
    mac.edit(0, 12, ctl)
    expect(await mac.save()).toBe(true)
    expect(mock.macMap[0][12]).toEqual(ctl)
    expect(mock.keymap).toEqual(DEFAULT_KEYMAP)
    expect(dirtyCount(ed.getSnapshot())).toBe(1)
    await ed.save()
    await mac.resetDefault()
    expect(mock.macMap).toEqual(initial)
    expect(mock.keymap[0][12].p2).toBe(29)
    await store.disconnect()
  })
  it('loads the keymap from the dongle', async () => {
    const { ed } = await setup()
    expect(ed.getSnapshot().device).toEqual(DEFAULT_KEYMAP)
  })

  it('edits, undoes and redoes', async () => {
    const { ed } = await setup()
    ed.edit(0, 12, ctl)
    expect(dirtyCount(ed.getSnapshot())).toBe(1)
    ed.undoEdit()
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
    ed.redoEdit()
    expect(ed.getSnapshot().draft![0][12]).toEqual(ctl)
    ed.discard()
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
  })

  it('saves only the changes and commits', async () => {
    const { ed, mock } = await setup()
    const crc0 = mock.info.cfg_crc
    ed.edit(0, 12, ctl)
    mock.log.length = 0
    await ed.save()
    expect(mock.log.map((l) => l.cmd)).toEqual(['GET_STATUS', 'KEYMAP_WRITE', 'KEYMAP_COMMIT', 'GET_STATUS'])
    expect(mock.keymap[0][12]).toEqual(ctl)
    expect(mock.info.cfg_crc).not.toBe(crc0)
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
  })

  it('does not commit or discard an interrupted write from another session', async () => {
    const { store, ed, mock } = await setup()
    await store.device.request('KEYMAP_WRITE', { layer: 0, start: 13, bindings: [ctl] })
    ed.edit(0, 12, ctl)
    mock.log.length = 0
    await expect(ed.save()).rejects.toMatchObject({ status: 'BUSY' })
    expect(mock.log.map((l) => l.cmd)).toEqual(['GET_STATUS'])
    expect(mock.staging?.[0][13]).toEqual(ctl)
    expect(mock.keymap[0][13]).toEqual(DEFAULT_KEYMAP[0][13])
    expect(dirtyCount(ed.getSnapshot())).toBe(1)
    await store.disconnect()
  })

  it('reports a binding the keyboard refuses and discards on the dongle', async () => {
    const { ed, mock } = await setup()
    ed.edit(0, 12, ctl)
    ed.edit(0, 26, ctl) // MO(SYS): fixed
    await expect(ed.save()).rejects.toMatchObject({ status: 'LOCKED' })
    expect(ed.getSnapshot().rejected).toEqual({ layer: 0, pos: 26, reason: 'LOCKED' })
    expect(mock.staging).toBeNull()
    expect(mock.keymap[0][12]).toEqual(DEFAULT_KEYMAP[0][12])
  })

  it('resets to the default keymap', async () => {
    const { ed, mock } = await setup()
    ed.edit(0, 12, ctl)
    await ed.save()
    await ed.resetDefault()
    expect(mock.keymap).toEqual(DEFAULT_KEYMAP)
    expect(ed.getSnapshot().device).toEqual(DEFAULT_KEYMAP)
  })

  it('recovers a draft after reconnect, keeping other device-side changes', async () => {
    const { ed, store, mock } = await setup()
    ed.edit(0, 12, ctl)
    mock.holdBootloader = true
    mock.onReboot!(0)
    mock.keymap[0][13] = ctl
    await store.demoBoot()
    await ed.load()
    expect(ed.getSnapshot().draft![0][12]).toEqual(ctl)
    expect(ed.getSnapshot().device![0][13]).toEqual(ctl)
    expect(dirtyCount(ed.getSnapshot())).toBe(1)
    expect(mock.log.some((e) => e.cmd === 'KEYMAP_WRITE')).toBe(false)
  })

  it('separates devices and asks before restoring a conflicting key', async () => {
    const { ed, store, mock } = await setup()
    const original = mock.halves[0].info!.device_id
    ed.edit(0, 12, ctl)
    async function reconnect(id: string) {
      mock.holdBootloader = true
      mock.onReboot!(0)
      mock.halves[0].info!.device_id = id
      await store.demoBoot()
      await ed.load()
    }
    await reconnect('abcd00000000abce')
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
    mock.keymap[0][12] = { ...ctl, p2: 5 }
    await reconnect(original)
    expect(ed.getSnapshot().conflict).not.toBeNull()
    expect(ed.getSnapshot().draft![0][12].p2).toBe(5)
    ed.resolveConflict(true)
    expect(ed.getSnapshot().draft![0][12]).toEqual(ctl)
    ed.discard()
    await reconnect(original)
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
  })

  it('keeps the draft dirty until the flash write is confirmed', async () => {
    const { ed, mock } = await setup()
    ed.edit(0, 12, ctl)
    mock.flags |= StatusFlag.SAVING
    const saved = ed.save()
    await new Promise((r) => setTimeout(r, 50))
    expect(ed.getSnapshot().saving).toBe(true)
    expect(dirtyCount(ed.getSnapshot())).toBe(1)
    mock.flags &= ~StatusFlag.SAVING
    expect(await saved).toBe(true)
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
  })

  it('does not report a successful save on a flash error', async () => {
    const { ed, mock } = await setup()
    ed.edit(0, 12, ctl)
    mock.flags |= StatusFlag.SAVE_ERR
    await expect(ed.save()).rejects.toMatchObject({ status: 'STORAGE' })
    expect(dirtyCount(ed.getSnapshot())).toBe(1)
    expect(ed.getSnapshot().saving).toBe(false)
  })

  it('is cleared on disconnect', async () => {
    const { ed, store } = await setup()
    ed.edit(0, 12, ctl)
    await store.disconnect()
    expect(ed.getSnapshot().status).toBe('idle')
  })
})
