import { describe, expect, it } from 'vitest'
import { Via, Channel } from '@/protocol/constants'
import { DeviceStore } from './store'

async function demo() {
  const store = new DeviceStore(null)
  await store.connectDemo({ latency: 1 })
  return { store, mock: store.mock! }
}

const until = async (f: () => boolean) => {
  for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 5))
  expect(f()).toBe(true)
}

describe('DeviceStore key events', () => {
  it('retries a temporarily offline relay during the initial handshake', async () => {
    const store = new DeviceStore(null)
    const opening = store.connectDemo({ latency: 30 })
    await until(() => !!store.mock)
    store.mock!.failNext = { cmd: 'GET_STATUS', status: 'OFFLINE' }
    await opening
    expect(store.mock!.failNext).toBeNull()
    expect(store.getSnapshot()).toMatchObject({ conn: 'connected', error: null })
    await store.disconnect()
  })

  it.each([Channel.BT1, Channel.UNKNOWN])('closes the dongle page on Bluetooth %i', async (channel) => {
    const { store, mock } = await demo()
    mock.channel = channel
    mock.slotCur = channel === Channel.UNKNOWN ? 7 : 0
    await store.refreshStatus()
    expect(store.getSnapshot().conn).toBe('idle')
    await store.refreshStatus()
    expect(store.getSnapshot().conn).toBe('idle')
  })
  it.each([Via.LEFT, Via.DONGLE])(
    'recovers on the same link after three missed status replies via %i',
    async (via) => {
      const { store, mock } = await demo()
      mock.via = via
      await store.refreshStatus()
      const client = store.device
      for (let i = 0; i < 3; i++) {
        mock.failNext = { cmd: 'GET_STATUS', status: 'OFFLINE' }
        await store.refreshStatus()
        expect(store.getSnapshot().conn).toBe(i === 2 ? 'reconnecting' : 'connected')
      }
      expect(store.getSnapshot().status).toBeNull()
      expect(store.getSnapshot().error).toBe('GET_STATUS: OFFLINE')
      await store.refreshStatus()
      expect(store.getSnapshot().conn).toBe('connected')
      expect(store.getSnapshot().error).toBeNull()
      expect(store.device).toBe(client)
      expect(store.getSnapshot().info[1]?.present).toBe(1)
      await store.disconnect()
    },
  )

  it('closes on a redacted inactive status without knowing the new slot', async () => {
    const { store, mock } = await demo()
    mock.channel = 0xfe
    mock.slotCur = 0xff
    await store.refreshStatus()
    expect(store.getSnapshot()).toMatchObject({ conn: 'idle', error: 'SWITCHED', status: null })
    expect(() => store.device).toThrow()
  })

  it('drops the original dongle when another slot becomes active during an outage', async () => {
    const { store, mock } = await demo()
    for (let i = 0; i < 3; i++) {
      mock.failNext = { cmd: 'GET_STATUS', status: 'OFFLINE' }
      await store.refreshStatus()
    }
    mock.slotCur = 5
    await store.refreshStatus()
    expect(store.getSnapshot()).toMatchObject({ conn: 'idle', error: 'SWITCHED' })
    expect(() => store.device).toThrow()
  })

  it('stays on while anyone uses them and goes off after the last release', async () => {
    const { store, mock } = await demo()
    const a = store.acquireKeyEvents()
    const b = store.acquireKeyEvents()
    await Promise.all([a.ready, b.ready])
    expect(mock.keyEvents).toBe(true)

    a.release()
    a.release() // twice is harmless
    await new Promise((r) => setTimeout(r, 20))
    expect(mock.keyEvents).toBe(true)

    b.release()
    await until(() => !mock.keyEvents)
  })

  it('tracks the keys held and the layers', async () => {
    const { store, mock } = await demo()
    const k = store.acquireKeyEvents()
    await k.ready
    mock.pressKey(12, true)
    mock.pressKey(56, true) // #1
    await until(() => store.getKeySnapshot().down.size === 2)
    expect(store.getKeySnapshot().layers & 0b10).toBeTruthy()
    mock.pressKey(12, false)
    mock.pressKey(56, false)
    await until(() => store.getKeySnapshot().down.size === 0)
    expect(store.getKeySnapshot().layers).toBe(1)
    k.release()
    expect(store.getKeySnapshot().down.size).toBe(0)
  })

  it('switches them on again after a reconnect', async () => {
    const { store, mock } = await demo()
    const k = store.acquireKeyEvents()
    await k.ready
    mock.holdBootloader = true
    mock.onReboot!(0)
    await until(() => store.getSnapshot().conn === 'reconnecting')
    mock.keyEvents = false // a rebooted keyboard forgets it
    await store.demoBoot()
    await until(() => mock.keyEvents)
    k.release()
    await until(() => !mock.keyEvents)
  })
})
