/**
 * Connection to the dongle as app state: connect / reconnect / demo mode,
 * the latest status and info of all three boards. Plain class + React hook
 * (useSyncExternalStore), no state library.
 */

import type { DeviceEvent, Info, StatusMsg } from '@/protocol/codec'
import {
  Via,
  Channel,
  HID_USAGE,
  HID_USAGE_PAGE,
  Link,
  StatusFlag,
  Target,
  USB_VID,
} from '@/protocol/constants'
import { DeviceClient, DeviceError } from './client'
import { MockDongle, MockPairDongle, MockTransport, type MockOptions } from './mock'
import type { PairDongle } from './pair-flow'
import { HID_FILTERS, WebHidTransport, isConfigDevice, type Transport } from './transport'

export type ConnState = 'idle' | 'connecting' | 'connected' | 'reconnecting'

export interface DeviceState {
  conn: ConnState
  demo: boolean
  name: string | null
  info: [Info | null, Info | null, Info | null] // dongle, left, right
  status: StatusMsg | null
  error: string | null
  /** Date.now() when the connection came up (null: not connected). */
  connectedAt: number | null
}

const INITIAL: DeviceState = {
  conn: 'idle',
  demo: false,
  name: null,
  info: [null, null, null],
  status: null,
  error: null,
  connectedAt: null,
}

/** Keys held on the keyboard and its layer mask (bit 0 = base), from EVT_KEY. */
export interface KeyState {
  down: ReadonlySet<number>
  layers: number
}
const KEYS_IDLE: KeyState = { down: new Set(), layers: 1 }

const POLL_MS = 2000
/** "axis57 2.4G": the BLE dongle. */
const DONGLE_PID = 0x5704

export class DeviceStore {
  private state: DeviceState = INITIAL
  private listeners = new Set<() => void>()
  private client: DeviceClient | null = null
  private hidDevice: HIDDevice | null = null
  private dongleSlot: number | null = null
  private missed = 0
  private polling: DeviceClient | null = null
  private poll: ReturnType<typeof setInterval> | null = null
  private unsubEvents: (() => void) | null = null
  private eventListeners = new Set<(e: DeviceEvent) => void>()
  private keyUsers = 0
  private keyOn: Promise<void> | null = null
  private keyState: KeyState = KEYS_IDLE
  private keyListeners = new Set<() => void>()
  /** The mock in demo mode (tests and the demo UI poke it). */
  mock: MockDongle | null = null
  /** Demo: the new dongle the pairing flow finds (created on first use). */
  demoNewDongle: MockPairDongle | null = null
  private readonly hid: HID | null

  constructor(
    hid: HID | null = typeof navigator !== 'undefined' && 'hid' in navigator ? navigator.hid : null,
  ) {
    this.hid = hid
    if (hid) {
      hid.addEventListener('connect', (e) => void this.onHidConnect(e.device))
      hid.addEventListener('disconnect', (e) => this.onHidDisconnect(e.device))
    }
  }

  // ---- React glue ------------------------------------------------------------------

  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }
  getSnapshot = () => this.state

  private set(patch: Partial<DeviceState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((cb) => cb())
  }

  /** Events from the dongle (key tester etc.). */
  onEvent(cb: (e: DeviceEvent) => void) {
    this.eventListeners.add(cb)
    return () => this.eventListeners.delete(cb)
  }

  // ---- key events: shared by the key tester and the overview ----------------------

  /**
   * Use EVT_KEY while the returned release() is not called. KEY_EVENTS is on
   * while anyone uses it (switched on again after a reconnect) and off after
   * the last release. @p ready settles with the first KEY_EVENTS request.
   */
  acquireKeyEvents(): { release: () => void; ready: Promise<void> } {
    this.keyUsers++
    const ready = this.keyUsers === 1 || !this.keyOn ? this.switchKeyEvents(true) : this.keyOn
    let done = false
    return {
      ready,
      release: () => {
        if (done) return
        done = true
        if (--this.keyUsers === 0) void this.switchKeyEvents(false).catch(() => {})
      },
    }
  }

  subscribeKeys = (cb: () => void) => {
    this.keyListeners.add(cb)
    return () => this.keyListeners.delete(cb)
  }
  getKeySnapshot = () => this.keyState

  private setKeys(k: KeyState) {
    this.keyState = k
    this.keyListeners.forEach((cb) => cb())
  }

  private switchKeyEvents(on: boolean): Promise<void> {
    if (!on) {
      this.keyOn = null
      this.setKeys(KEYS_IDLE)
    }
    if (!this.client || this.state.conn !== 'connected') return Promise.resolve()
    const req = this.client.request('KEY_EVENTS', { on }).then(() => {})
    if (on) {
      this.keyOn = req
      req.catch(() => {
        if (this.keyOn === req) this.keyOn = null
      })
    }
    return req
  }

  /** The request client; throws when not connected. */
  get device(): DeviceClient {
    if (!this.client || this.state.conn !== 'connected') throw new DeviceError('GET_STATUS', 'CLOSED')
    return this.client
  }

  // ---- connecting ------------------------------------------------------------------

  /** Ask the user to pick the dongle (needs a user gesture). */
  async connect() {
    if (!this.hid) throw new Error('WebHID not available')
    this.set({ error: null })
    const picked = await this.hid.requestDevice({ filters: HID_FILTERS })
    const dev = picked.find(isConfigDevice)
    if (!dev) return // dialog cancelled
    if (this.client) await this.disconnect()
    await this.open(dev)
  }

  /** Re-open a device the user granted before (page load, re-plug, after reboot). */
  async autoConnect() {
    if (this.client || !this.hid || this.state.conn === 'connected' || this.state.conn === 'connecting')
      return
    const devs = (await this.hid.getDevices()).filter(isConfigDevice)
    if (!this.client && this.getSnapshot().conn !== 'connecting' && devs.length === 1)
      await this.open(devs[0]).catch(() => {})
  }

  async connectDemo(opts: MockOptions = { live: true }) {
    await this.disconnect()
    const mock = new MockDongle(opts)
    this.mock = mock
    mock.onReboot = () => {
      mock.inBootloader = true
      // the demo dongle comes back after a short while, unless an update waits for a file
      void this.drop('reconnecting').then(() => {
        if (!mock.holdBootloader) setTimeout(() => void this.demoBoot(), 1500)
      })
    }
    await this.attach(new MockTransport(mock), true)
  }

  /** Demo: the dongle leaves its bootloader and enumerates again. */
  async demoBoot() {
    const mock = this.mock
    if (!mock || !mock.inBootloader) return
    mock.inBootloader = false
    mock.holdBootloader = false
    if (mock.live) mock.startLive()
    await this.attach(new MockTransport(mock), true)
  }

  async disconnect() {
    this.hidDevice = null
    await this.drop('idle')
    this.mock = null
  }

  private async open(dev: HIDDevice) {
    this.set({ conn: 'connecting', error: null })
    const t = new WebHidTransport(dev)
    try {
      await t.open()
      this.hidDevice = dev
      await this.attach(t, false)
    } catch (e) {
      await t.close()
      this.set({ conn: 'idle', error: e instanceof Error ? e.message : String(e) })
      throw e
    }
  }

  // A USB dongle can answer locally before its wireless configuration relay is ready.
  private async initialStatus(c: DeviceClient) {
    for (let attempt = 0; ; attempt++) {
      try {
        const status = await c.request('GET_STATUS', {}, { retries: 0 })
        if (attempt >= 2 || status.via !== Via.DONGLE || status.half[0].link === Link.UP) return status
        // Keep standalone dongles accessible for firmware updates.
      } catch (e) {
        if (attempt >= 2 || !(e instanceof DeviceError) || !['TIMEOUT', 'BUSY', 'OFFLINE'].includes(e.status))
          throw e
      }
      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)))
      if (this.client !== c) throw new DeviceError('GET_STATUS', 'CLOSED')
    }
  }

  private async attach(t: Transport, demo: boolean) {
    this.set({ conn: 'connecting', demo, name: t.name })
    const c = new DeviceClient(t)
    this.client = c
    this.unsubEvents = c.onEvent((e) => this.onDeviceEvent(e))
    try {
      const dongle = await c.request('GET_INFO', { target: Target.DONGLE })
      const status = await this.initialStatus(c)
      if (c !== this.client) return
      if (this.leftDongle(status)) return
      this.set({ info: [dongle, null, null], status })
      await Promise.all([this.refreshInfo(Target.LEFT), this.refreshInfo(Target.RIGHT)])
    } catch (e) {
      if (c !== this.client) return
      await this.drop('idle')
      this.set({ error: e instanceof Error ? e.message : String(e) })
      throw e
    }
    if (c !== this.client) return
    this.set({ conn: 'connected', connectedAt: Date.now() })
    this.poll = setInterval(() => {
      if (this.polling || c !== this.client) return
      this.polling = c
      void this.refreshStatus().finally(() => {
        if (this.polling === c) this.polling = null
      })
    }, POLL_MS)
    // the keyboard forgets KEY_EVENTS on a new connection
    if (this.keyUsers > 0) void this.switchKeyEvents(true).catch(() => {})
  }

  private async drop(conn: ConnState) {
    if (this.poll) clearInterval(this.poll)
    this.poll = null
    this.polling = null
    this.missed = 0
    this.dongleSlot = null
    this.unsubEvents?.()
    this.unsubEvents = null
    const c = this.client
    this.client = null
    this.keyOn = null
    if (this.keyState !== KEYS_IDLE) this.setKeys(KEYS_IDLE)
    this.set({ ...INITIAL, conn, demo: this.state.demo && conn !== 'idle' })
    await c?.close()
  }

  private async onHidConnect(dev: HIDDevice) {
    if (!isConfigDevice(dev)) return
    if (this.state.conn === 'idle' || this.state.conn === 'reconnecting') {
      // the browser needs a moment before the re-enumerated device opens
      await new Promise((r) => setTimeout(r, 300))
      if (this.client || this.getSnapshot().conn === 'connecting') return
      await this.open(dev).catch(() => {})
    }
  }

  private onHidDisconnect(dev: HIDDevice) {
    if (dev === this.hidDevice) {
      this.hidDevice = null
      void this.drop('reconnecting')
    }
  }

  // ---- a second device: the dongle being bound --------------------------------------

  /**
   * Ask the user for a dongle to bind (WebHID picker, needs a user gesture)
   * and open it next to the keyboard. The dongle the page talks through
   * already is reused (one client per device). null: cancelled.
   */
  async openPairDongle(): Promise<PairDongle | null> {
    if (this.state.demo && this.mock) {
      if (!this.demoNewDongle) {
        this.demoNewDongle = new MockPairDongle(this.mock.nearby.length + 1)
        this.mock.nearby.push(this.demoNewDongle)
      }
      const c = new DeviceClient(new MockTransport(this.demoNewDongle))
      return { client: c, close: () => c.close() }
    }
    if (!this.hid) return null
    const picked = await this.hid.requestDevice({
      filters: [{ vendorId: USB_VID, productId: DONGLE_PID, usagePage: HID_USAGE_PAGE, usage: HID_USAGE }],
    })
    const dev = picked.find(isConfigDevice)
    if (!dev) return null
    if (dev === this.hidDevice && this.client) {
      const c = this.client
      return { client: c, close: async () => {} }
    }
    const t = new WebHidTransport(dev)
    await t.open()
    const c = new DeviceClient(t)
    return { client: c, close: () => c.close() }
  }

  // ---- data ---------------------------------------------------------------------

  async refreshStatus() {
    const client = this.client
    if (!client) return
    try {
      const status = await client.request('GET_STATUS', {}, { retries: 0 })
      if (this.client !== client) return
      if (this.leftDongle(status)) return
      const recovering = this.missed >= 3
      this.missed = 0
      if (recovering) {
        // Re-read identities before remounting editors. The USB relay may have changed its peer.
        await Promise.all([Target.DONGLE, Target.LEFT, Target.RIGHT].map((t) => this.refreshInfo(t)))
        if (this.client !== client) return
        this.set({ status, error: null, conn: 'connected', connectedAt: Date.now() })
        if (this.keyUsers) void this.switchKeyEvents(true).catch(() => {})
      } else this.applyStatus(status)
    } catch (e) {
      if (client !== this.client || ++this.missed !== 3) return
      this.keyOn = null
      this.setKeys(KEYS_IDLE)
      // Keep probing the same HID handle; no permission prompt or switch to a different board.
      this.set({
        conn: 'reconnecting',
        error: e instanceof Error ? e.message : String(e),
        status: null,
        connectedAt: null,
        info: [null, null, null],
      })
    }
  }

  /** A successful write can precede flash persistence by several hundred ms. */
  async confirmSave(client: DeviceClient, crc?: number) {
    for (let i = 0; i < 20; i++) {
      if (this.client !== client || this.state.conn !== 'connected')
        throw new DeviceError('GET_STATUS', 'CLOSED')
      const status = await client.request('GET_STATUS', {}, { retries: 0 })
      if (this.client !== client || this.state.conn !== 'connected')
        throw new DeviceError('GET_STATUS', 'CLOSED')
      if (this.leftDongle(status)) throw new DeviceError('GET_STATUS', 'CLOSED')
      this.applyStatus(status)
      if (status.via !== null && status.half[0].link !== Link.UP)
        throw new DeviceError('GET_STATUS', 'OFFLINE')
      if (status.flags & StatusFlag.SAVE_ERR) throw new DeviceError('GET_STATUS', 'STORAGE')
      if (!(status.flags & StatusFlag.SAVING) && (crc === undefined || status.cfg_crc === crc)) return
      await new Promise((resolve) => setTimeout(resolve, 300))
    }
    throw new DeviceError('GET_STATUS', 'TIMEOUT')
  }

  async refreshInfo(target: number) {
    const client = this.client
    if (!client) return
    const info = await client.request('GET_INFO', { target }).catch(() => null)
    if (client !== this.client) return
    const next = [...this.state.info] as DeviceState['info']
    next[target] = info
    this.set({ info: next })
  }

  // Higher Bluetooth slots use UNKNOWN plus a valid slot number.
  private leftDongle(status: StatusMsg) {
    if (status.via !== Via.DONGLE || status.half[0].link !== Link.UP) return false
    const bt =
      status.channel !== null &&
      (status.channel <= Channel.BT3 ||
        (status.channel === Channel.UNKNOWN && status.slot !== null && status.slot < 10))
    const slot = status.slot
    // Explicit inactive marker from v0.4. Older firmware exposes the destination instead.
    let switched = status.channel === 0xfe || bt || status.channel === Channel.WIRED
    if (status.channel === Channel.DONGLE && slot !== null && slot < 10) {
      this.dongleSlot ??= slot
      switched = this.dongleSlot !== slot
    }
    if (!switched) return false
    void this.disconnect()
    this.set({ error: 'SWITCHED' })
    return true
  }

  private applyStatus(status: StatusMsg) {
    const prev = this.state.status
    this.set({ status })
    // a half (re)connected: it may run other firmware now
    status.half.forEach((h, i) => {
      if (h.link === Link.UP && prev?.half[i].link !== Link.UP) void this.refreshInfo(i + 1)
    })
  }

  private onDeviceEvent(e: DeviceEvent) {
    if (e.event === 'EVT_STATUS') {
      if (this.leftDongle(e.payload)) return
      if (this.state.conn === 'connected') this.applyStatus(e.payload)
    }
    if (e.event === 'EVT_INFO') {
      const next = [...this.state.info] as DeviceState['info']
      next[e.payload.target] = e.payload
      this.set({ info: next })
    }
    if (e.event === 'EVT_KEY' && this.keyUsers > 0) {
      const { pos, pressed, layers } = e.payload
      const down = new Set(this.keyState.down)
      if (pressed) down.add(pos)
      else down.delete(pos)
      this.setKeys({ down, layers })
    }
    this.eventListeners.forEach((cb) => cb(e))
  }
}

export const deviceStore = new DeviceStore()
