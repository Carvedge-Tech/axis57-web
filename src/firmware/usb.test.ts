import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MockDongle } from '@/device/mock'
import { DeviceStore, usbTarget } from '@/device/store'
import { Cmd, HID_USAGE, HID_USAGE_PAGE, Link, Target, USB_VID, Via } from '@/protocol/constants'
import { encodeResponse } from '@/protocol/device-codec'
import { makeUf2 } from './uf2'
import { firmwareUpdater } from './updater'

/** Exercise the actual WebHID transport, including loss of the last reply on USB reset. */
class Board extends EventTarget {
  vendorId = USB_VID
  productId: number
  productName = 'axis57'
  collections = [{ usagePage: HID_USAGE_PAGE, usage: HID_USAGE }]
  opened = false
  model: MockDongle
  version = 'v0.5.4'
  setId = 123
  legacy = false
  boot = vi.fn()
  readonly role: number
  constructor(role: number) {
    super()
    this.role = role
    this.productId = role === Via.DONGLE ? 0x5704 : 0x5702
    this.model = new MockDongle({ latency: 0, via: role })
    this.model.subscribe((r) => this.reply(r))
  }
  open = vi.fn(async () => {
    this.opened = true
  })
  async close() {
    this.opened = false
  }
  seq = 0
  reply(r: Uint8Array) {
    this.dispatchEvent(
      Object.assign(new Event('inputreport'), { data: new DataView(r.buffer, r.byteOffset, r.length) }),
    )
  }
  async sendReport(_id: number, r: Uint8Array) {
    this.seq = r[1]
    if (r[2] === Cmd.GET_LOCAL && !this.legacy) {
      this.reply(
        encodeResponse(r[1], r[2], 'OK', [
          this.role,
          this.setId,
          0,
          0,
          0,
          ...new TextEncoder().encode(this.version),
        ]),
      )
    } else if (r[2] === Cmd.BOOTLOADER) this.boot()
    else this.model.receive(r)
  }
}

class Bus extends EventTarget {
  boards: Board[] = []
  store = new DeviceStore(this as unknown as HID)
  getDevices = async () => this.boards
  requestDevice = vi.fn(async () => this.boards)
  plug(board: Board) {
    this.boards.push(board)
    this.dispatchEvent(Object.assign(new Event('connect'), { device: board }))
  }
  unplug(board: Board) {
    this.boards = this.boards.filter((b) => b !== board)
    this.dispatchEvent(Object.assign(new Event('disconnect'), { device: board }))
  }
}

const tick = (ms = 1000) => vi.advanceTimersByTimeAsync(ms)
async function connected(role: number = Via.RIGHT) {
  const bus = new Bus()
  const board = new Board(role)
  bus.boards = [board]
  const task = bus.store.autoConnect()
  await tick(30)
  await task
  return { bus, board, store: bus.store, up: firmwareUpdater(bus.store) }
}

function beginRight(up: ReturnType<typeof firmwareUpdater>) {
  up.begin(Target.RIGHT, { connected: true, fromVersion: 'v0.5.4' })
  up.setImage({ name: 'axis57-right-v0.5.5.uf2', version: 'v0.5.5', data: makeUf2(4), source: 'file' })
  up.next()
}

describe('USB firmware installation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('right USB can disappear before the relayed BOOTLOADER response', async () => {
    const { bus, board, up } = await connected()
    beginRight(up)
    board.boot.mockImplementation(() => setTimeout(() => bus.unplug(board), 20))
    const p = up.enterBootloader()
    await tick(300)
    await p
    expect(up.getSnapshot()).toMatchObject({ step: 'copy', error: null, loading: false })
    expect(board.boot).toHaveBeenCalledOnce()
  })

  it('uses the direct USB identity even when the right radio link is down', async () => {
    const { store, board } = await connected()
    board.model.setHalf(1, { link: Link.OFFLINE })
    await tick(50)
    expect(store.getSnapshot().local).toMatchObject({ target: Target.RIGHT, version: 'v0.5.4' })
  })

  it('prefers the unique wired half over a connected receiver on the firmware page', async () => {
    const { store, bus, board } = await connected(Via.DONGLE)
    const stop = store.watchFirmwareUsb()
    const left = new Board(Via.LEFT)
    bus.plug(left)
    await tick()
    expect(store.getSnapshot().status?.via).toBe(Via.LEFT)
    expect(board.opened).toBe(false)
    expect(bus.requestDevice).not.toHaveBeenCalled()
    stop()
  })

  it('handles an OS send error followed by a later physical removal', async () => {
    const { bus, board, up } = await connected()
    beginRight(up)
    board.boot.mockImplementation(() => {
      setTimeout(() => bus.unplug(board), 350)
      throw new DOMException('Device lost', 'NetworkError')
    })
    const p = up.enterBootloader()
    await tick()
    await p
    expect(up.getSnapshot()).toMatchObject({ step: 'copy', error: null })
  })

  it('does not reset twice or claim success on a silent, still present board', async () => {
    const { board, up } = await connected()
    beginRight(up)
    const p = up.enterBootloader()
    await up.enterBootloader()
    await tick(4000)
    await p
    expect(up.getSnapshot()).toMatchObject({ step: 'bootloader', error: 'noAck', loading: false })
    expect(board.boot).toHaveBeenCalledOnce()
  })

  it('does not treat an explicit rejection or manual disconnect as a reboot', async () => {
    const { board, store, up } = await connected()
    beginRight(up)
    board.boot.mockImplementationOnce(() => board.reply(encodeResponse(board.seq, Cmd.BOOTLOADER, 'OFFLINE')))
    await up.enterBootloader()
    expect(up.getSnapshot()).toMatchObject({ step: 'bootloader', error: 'offline' })
    board.boot.mockImplementationOnce(() => void store.disconnect())
    const p = up.enterBootloader()
    await tick(1500)
    await p
    expect(up.getSnapshot().step).toBe('bootloader')
  })

  it('does not mistake a wireless drop for a USB reset after ACK', async () => {
    const { board, bus, up } = await connected()
    beginRight(up)
    board.boot.mockImplementation(() => {
      board.reply(encodeResponse(board.seq, Cmd.BOOTLOADER, 'OK'))
      board.model.setHalf(1, { link: Link.OFFLINE })
    })
    const p = up.enterBootloader()
    await tick(200)
    expect(up.getSnapshot().step).toBe('bootloader')
    bus.unplug(board)
    await p
    expect(up.getSnapshot()).toMatchObject({ step: 'copy', error: null })
  })

  it('reads back the target version from the same set, never a different half or receiver', async () => {
    const { store, board, bus, up } = await connected()
    const stop = store.watchFirmwareUsb()
    beginRight(up)
    board.boot.mockImplementation(() => bus.unplug(board))
    await up.enterBootloader()
    up.copiedByHand()
    for (const other of [
      new Board(Via.DONGLE),
      new Board(Via.LEFT),
      Object.assign(new Board(Via.RIGHT), { setId: 221 }),
    ]) {
      other.version = 'v0.5.5'
      bus.plug(other)
      await tick(550)
      expect(store.getSnapshot().conn).not.toBe('connected')
      expect(up.getSnapshot().step).toBe('verify')
    }
    const right = new Board(Via.RIGHT)
    right.version = 'v0.5.5'
    right.model.setHalf(1, { link: Link.OFFLINE })
    bus.plug(right)
    await tick()
    expect(up.getSnapshot()).toMatchObject({ step: 'done', result: 'ok', newVersion: 'v0.5.5' })
    up.close()
    stop()
  })

  it('can use legacy status and retries after a transient failure to open', async () => {
    const bus = new Bus()
    const stop = bus.store.watchFirmwareUsb()
    const right = new Board(Via.RIGHT)
    right.legacy = true
    right.open.mockRejectedValueOnce(new Error('Not ready'))
    bus.plug(right)
    await tick(1500)
    expect(right.open).toHaveBeenCalledTimes(2)
    expect(usbTarget(bus.store.getSnapshot())).toBe(Target.RIGHT)
    expect(bus.store.getSnapshot().local).toBeNull()
    stop()
  })

  it('finds an already attached wired half on page entry, even with a receiver', async () => {
    const bus = new Bus()
    bus.boards = [new Board(Via.DONGLE), new Board(Via.RIGHT)]
    const stop = bus.store.watchFirmwareUsb()
    await tick()
    expect(usbTarget(bus.store.getSnapshot())).toBe(Target.RIGHT)
    stop()
  })

  it('does not pick at random between halves or prompt without a gesture', async () => {
    const bus = new Bus()
    bus.boards = [new Board(Via.LEFT), new Board(Via.RIGHT)]
    const stop = bus.store.watchFirmwareUsb()
    await tick()
    expect(bus.store.getSnapshot().conn).toBe('idle')
    expect(bus.requestDevice).not.toHaveBeenCalled()
    bus.unplug(bus.boards[0])
    await tick()
    expect(usbTarget(bus.store.getSnapshot())).toBe(Target.RIGHT)
    stop()
  })

  it('leaves an existing connection alone outside the firmware screen and on picker cancel', async () => {
    const { bus, store, board } = await connected(Via.DONGLE)
    const stop = store.watchFirmwareUsb()
    bus.plug(new Board(Via.LEFT))
    stop()
    await tick()
    bus.requestDevice.mockResolvedValueOnce([])
    await store.connect()
    expect(board.opened).toBe(true)
    expect(usbTarget(store.getSnapshot())).toBe(Target.DONGLE)
  })

  it('keeps a pending wired plug when the receiver switches away during enumeration', async () => {
    const { bus, store, board } = await connected(Via.DONGLE)
    const stop = store.watchFirmwareUsb()
    bus.plug(new Board(Via.LEFT))
    board.model.channel = 0xfe
    const p = store.refreshStatus()
    await tick()
    await p
    expect(usbTarget(store.getSnapshot())).toBe(Target.LEFT)
    expect(board.open).toHaveBeenCalledOnce()
    stop()
  })

  it('rechecks granted devices when the browser loses the disconnect event', async () => {
    const { bus, board, up } = await connected()
    beginRight(up)
    board.boot.mockImplementation(() => {
      bus.boards = []
    })
    const p = up.enterBootloader()
    await tick(3000)
    await p
    expect(up.getSnapshot()).toMatchObject({ step: 'copy', error: null })
  })

  it('opening another half before restart cannot redirect a pending update', async () => {
    const { bus, board, up } = await connected()
    beginRight(up)
    bus.unplug(board)
    const left = new Board(Via.LEFT)
    bus.plug(left)
    await tick()
    await up.enterBootloader()
    expect(up.getSnapshot()).toMatchObject({ step: 'bootloader', error: 'offline' })
    expect(left.boot).not.toHaveBeenCalled()
    expect(board.boot).not.toHaveBeenCalled()
  })

  it('keeps the selected receiver when opening the picker fires a half arrival', async () => {
    const { bus, board, store } = await connected(Via.DONGLE)
    const stop = store.watchFirmwareUsb()
    const left = new Board(Via.LEFT)
    bus.requestDevice.mockImplementationOnce(async () => {
      bus.plug(left)
      return [board]
    })
    const choose = store.connect()
    await tick()
    await choose
    expect(usbTarget(store.getSnapshot())).toBe(Target.DONGLE)
    expect(left.open).not.toHaveBeenCalled()
    stop()
  })

  it('does not reopen a receiver after switching hosts', async () => {
    const { bus, store, board } = await connected(Via.DONGLE)
    board.model.channel = 0xfe
    const p = store.refreshStatus()
    await tick(20)
    await p
    const stop = store.watchFirmwareUsb()
    await tick()
    expect(store.getSnapshot()).toMatchObject({ conn: 'idle', error: 'SWITCHED' })
    expect(board.open).toHaveBeenCalledOnce()
    expect(bus.requestDevice).not.toHaveBeenCalled()
    stop()
  })
})
