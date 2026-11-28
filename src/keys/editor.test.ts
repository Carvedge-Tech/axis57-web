import { describe, expect, it } from 'vitest'
import { DeviceStore } from '@/device/store'
import { BindingType as T } from '@/protocol/constants'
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
    expect(mock.log.map((l) => l.cmd)).toEqual(['KEYMAP_WRITE', 'KEYMAP_COMMIT'])
    expect(mock.keymap[0][12]).toEqual(ctl)
    expect(mock.info.cfg_crc).not.toBe(crc0)
    expect(dirtyCount(ed.getSnapshot())).toBe(0)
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

  it('is cleared on disconnect', async () => {
    const { ed, store } = await setup()
    ed.edit(0, 12, ctl)
    await store.disconnect()
    expect(ed.getSnapshot().status).toBe('idle')
  })
})
