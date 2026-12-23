import { describe, expect, it, vi } from 'vitest'
import { DeviceStore } from '@/device/store'
import { Hw, Link, Target } from '@/protocol/constants'
import { memoryDrive } from './drive'
import { makeUf2, DONGLE_FAMILY } from './uf2'
import { firmwareUpdater } from './updater'

async function setup() {
  const store = new DeviceStore(null)
  await store.connectDemo({ latency: 0 })
  return { store, up: firmwareUpdater(store), mock: store.mock! }
}

const img = (version: string | null = 'v0.3.0') => ({
  name: 'x.uf2',
  data: makeUf2(4),
  version,
  source: 'file' as const,
})

describe('firmware updater', () => {
  it('updates the dongle: bootloader, copy, comes back with the new version', async () => {
    const { store, up, mock } = await setup()
    up.begin(Target.DONGLE, { connected: true, fromVersion: 'v0.2.0' })
    up.setImage(img())
    up.next()
    expect(up.getSnapshot().step).toBe('bootloader')
    await up.enterBootloader()
    expect(up.getSnapshot().step).toBe('copy')
    expect(store.getSnapshot().conn).toBe('reconnecting')
    expect(mock.inBootloader).toBe(true)
    await up.copyToDrive()
    await vi.waitFor(() => expect(up.getSnapshot().step).toBe('done'), { timeout: 3000 })
    expect(up.getSnapshot()).toMatchObject({ result: 'ok', newVersion: 'v0.3.0' })
    expect(store.getSnapshot().conn).toBe('connected')
  })

  it('updates a half through the dongle', async () => {
    const { store, up } = await setup()
    up.begin(Target.RIGHT, { connected: true, fromVersion: 'v0.2.0' })
    up.setImage(img('v0.2.1'))
    up.next()
    await up.enterBootloader()
    expect(store.getSnapshot().status!.half[1].link).toBe(Link.OFFLINE)
    await up.copyToDrive()
    await vi.waitFor(() => expect(up.getSnapshot().step).toBe('done'), { timeout: 4000 })
    expect(up.getSnapshot()).toMatchObject({ result: 'ok', newVersion: 'v0.2.1' })
  })

  it('refuses a file that is not valid AXIS-57 firmware', async () => {
    const { up } = await setup()
    up.begin(Target.DONGLE, { connected: true, fromVersion: null })
    up.setImage({ ...img(), data: new Uint8Array(512) })
    expect(up.getSnapshot()).toMatchObject({ image: null, imageError: 'magic' })
    up.next()
    expect(up.getSnapshot().step).toBe('choose')
  })

  it('refuses an image for the other chip of the dongle', async () => {
    const { up } = await setup()
    up.begin(Target.DONGLE, { connected: true, fromVersion: null, hw: Hw.DONGLE })
    up.setImage(img()) // keyboard-half image
    expect(up.getSnapshot()).toMatchObject({ image: null, imageError: 'chip' })
    up.setImage({ ...img(), data: makeUf2(4, 0x1000, DONGLE_FAMILY) })
    expect(up.getSnapshot().imageError).toBeNull()
  })

  it('reports a half that is not connected', async () => {
    const { up, mock } = await setup()
    up.begin(Target.LEFT, { connected: true, fromVersion: null })
    up.setImage(img())
    up.next()
    mock.setHalf(0, { link: Link.OFFLINE })
    await up.enterBootloader()
    expect(up.getSnapshot()).toMatchObject({ step: 'bootloader', error: 'offline' })
  })

  it('flags a folder that is not the bootloader drive', async () => {
    const { up } = await setup()
    up.begin(Target.DONGLE, { connected: false, fromVersion: null })
    up.setImage(img())
    up.next()
    up.skipBootloader()
    up.picker = () => async () => ({
      name: 'Documents',
      getFileHandle: async () => {
        throw new DOMException('', 'NotFoundError')
      },
    })
    await up.copyToDrive()
    expect(up.getSnapshot()).toMatchObject({ step: 'copy', error: 'notUf2' })
  })

  it('without a connection only copies (old firmware)', async () => {
    const { up } = await setup()
    let written = 0
    up.begin(Target.DONGLE, { connected: false, fromVersion: null })
    up.setImage(img())
    up.next()
    up.skipBootloader()
    up.picker = () => async () => memoryDrive((d) => (written = d.length))
    await up.copyToDrive()
    expect(written).toBe(4 * 512)
    expect(up.getSnapshot()).toMatchObject({ step: 'done', result: 'ok' })
  })
})
