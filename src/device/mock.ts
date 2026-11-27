/**
 * A simulated dongle (and halves) speaking the real protocol, byte for byte.
 * Used by the demo mode, during development without hardware, and by the
 * component / e2e tests.
 */
import type { Info, StatusMsg } from '@/protocol/codec'
import {
  BATTERY_UNKNOWN,
  Cap,
  Cmd,
  HalfCap,
  Hw,
  Link,
  MAC_UNKNOWN,
  PROTOCOL_VERSION,
  PowerFlag,
  StatusFlag,
  Sync,
  Target,
  type CmdName,
  type StatusName,
} from '@/protocol/constants'
import {
  decodeRequest,
  encodeEvent,
  encodeInfo,
  encodeLocks,
  encodeResponse,
  encodeSetting,
  encodeSettings,
  encodeStatus,
} from '@/protocol/device-codec'
import { DEFAULT_SETTINGS, SETTINGS, settingValid, type SettingValues } from '@/protocol/settings'
import { EXISTS_MASK, lockedMask } from '@/keys/rules'
import type { Transport } from './transport'

export interface MockHalf {
  link: number
  battery: number
  power: number
  rssi: number
  info: Info | null // null: firmware without AXP_INFO
}

export interface MockOptions {
  /** Response delay in ms. */
  latency?: number
  rightOffline?: boolean
  oldHalves?: boolean
  /** Simulate battery drain and RSSI changes. */
  live?: boolean
}

type Handler = (args: Record<string, unknown>) => { status: StatusName; payload?: number[] }

export class MockDongle {
  readonly info: Info = {
    target: Target.DONGLE,
    present: 1,
    proto: PROTOCOL_VERSION,
    hw: Hw.DONGLE,
    caps: Cap.SETTINGS | Cap.KEYMAP | Cap.KEY_EVENTS | Cap.MIC_TEST | Cap.SYNC,
    cfg_crc: 0x5a17c0de,
    version: 'v0.2.0',
    device_id: 'a57d0e1e00c0ffee',
  }
  readonly halves: [MockHalf, MockHalf]
  flags: number = StatusFlag.HOST_UP
  mac = 0
  bleMac: [number, number, number] = [0, 1, 0]
  settings: SettingValues = { ...DEFAULT_SETTINGS }
  /** Answer the next command matching @p cmd with this status (tests). */
  failNext: { cmd: CmdName; status: StatusName } | null = null
  /** Calls seen, for tests. */
  readonly log: { cmd: CmdName; args: Record<string, unknown> }[] = []
  onIdentify?: (target: number) => void
  onReboot?: (target: number) => void

  private listeners = new Set<(r: Uint8Array) => void>()
  private timer: ReturnType<typeof setInterval> | null = null
  private lastStatus = ''
  private readonly latency: number
  private readonly handlers: Partial<Record<CmdName, Handler>>

  constructor(opts: MockOptions = {}) {
    this.latency = opts.latency ?? 8
    const halfInfo = (target: number, hw: number, caps: number, crc = 0x5a17c0de): Info => ({
      target,
      present: 1,
      proto: 1,
      hw,
      caps,
      cfg_crc: crc,
      version: 'v0.2.0',
      device_id: target === Target.LEFT ? '1ef7001122334455' : 'a19f0066778899aa',
    })
    this.halves = [
      {
        link: Link.UP,
        battery: 86,
        power: 0,
        rssi: -46,
        info: opts.oldHalves
          ? null
          : halfInfo(Target.LEFT, Hw.LEFT, HalfCap.SYNC | HalfCap.BLE_MAC | HalfCap.MIC),
      },
      {
        link: opts.rightOffline ? Link.OFFLINE : Link.UP,
        battery: 63,
        power: PowerFlag.USB | PowerFlag.CHARGING,
        rssi: -58,
        info: opts.oldHalves ? null : halfInfo(Target.RIGHT, Hw.RIGHT, HalfCap.SYNC),
      },
    ]
    this.handlers = {
      GET_INFO: ({ target }) => {
        const t = target as number
        if (t === Target.DONGLE) return { status: 'OK', payload: encodeInfo(this.info) }
        if (t !== Target.LEFT && t !== Target.RIGHT) return { status: 'BAD_ARG' }
        // last known info, also while offline; present = 0 if the half never reported
        const info = this.halves[t - 1].info ?? { ...EMPTY_INFO, target: t }
        return { status: 'OK', payload: encodeInfo(info) }
      },
      GET_STATUS: () => ({ status: 'OK', payload: encodeStatus(this.status()) }),
      IDENTIFY: ({ target }) => {
        const t = target as number
        if (t > Target.RIGHT) return { status: 'BAD_ARG' }
        if (t !== Target.DONGLE && this.halves[t - 1].link !== Link.UP) return { status: 'OFFLINE' }
        this.onIdentify?.(t)
        return { status: 'OK' }
      },
      GET_SETTINGS: () => ({
        status: 'OK',
        payload: encodeSettings(SETTINGS.map((m) => ({ id: m.id, value: this.settings[m.id] }))),
      }),
      SET_SETTING: ({ id, value }) => {
        const i = id as number
        const v = value as number
        if (!settingValid(i, v)) return { status: 'BAD_ARG' }
        this.settings[i] = v
        this.configChanged()
        return { status: 'OK', payload: encodeSetting({ id: i, value: v }) }
      },
      RESET_SETTINGS: () => {
        this.settings = { ...DEFAULT_SETTINGS }
        this.configChanged()
        return { status: 'OK' }
      },
      SET_MAC: ({ target, state }) => {
        const t = target as number
        const st = state as number
        if (st > 2 || t > 3) return { status: 'BAD_ARG' }
        if (t === 0) this.mac = st
        else if (this.halves[0].link !== Link.UP) return { status: 'OFFLINE' }
        else if (!this.halves[0].info) return { status: 'NOT_SUPPORTED' }
        else this.bleMac[t - 1] = st
        this.maybeEmitStatus()
        return { status: 'OK' }
      },
      GET_LOCKS: ({ layer }) => {
        const l = layer as number
        if (l > 3) return { status: 'BAD_ARG' }
        return {
          status: 'OK',
          payload: encodeLocks({ layer: l, exists: EXISTS_MASK, locked: lockedMask(l) }),
        }
      },
      BOOTLOADER: ({ target }) => {
        const t = target as number
        if (t > Target.RIGHT) return { status: 'BAD_ARG' }
        if (t !== Target.DONGLE && this.halves[t - 1].link !== Link.UP) return { status: 'OFFLINE' }
        setTimeout(() => {
          if (t === Target.DONGLE) this.onReboot?.(t)
          else this.setHalf((t - 1) as 0 | 1, { link: Link.OFFLINE })
        }, 200)
        return { status: 'OK' }
      },
    }
    if (opts.live) this.startLive()
  }

  status(): StatusMsg {
    const half = (h: MockHalf) => {
      const up = h.link === Link.UP
      return {
        link: h.link,
        battery: up ? h.battery : BATTERY_UNKNOWN,
        power: up ? h.power : 0,
        sync: !h.info
          ? Sync.UNKNOWN
          : h.info.cfg_crc === this.info.cfg_crc
            ? Sync.OK
            : up
              ? Sync.SENDING
              : Sync.PENDING,
        rssi: up ? h.rssi : 0,
      }
    }
    return {
      flags: this.flags,
      mac: this.mac,
      cfg_crc: this.info.cfg_crc,
      half: [half(this.halves[0]), half(this.halves[1])],
      ble_mac: this.halves[0].info ? this.bleMac : [MAC_UNKNOWN, MAC_UNKNOWN, MAC_UNKNOWN],
    }
  }

  /** New configuration CRC (a stand-in for the firmware's CRC-32) and its status event. */
  configChanged() {
    let h = 0x811c9dc5
    for (const m of SETTINGS) h = Math.imul(h ^ this.settings[m.id], 0x01000193) >>> 0
    this.info.cfg_crc = h
    this.maybeEmitStatus()
    this.halves.forEach((_, i) => this.syncHalf(i as 0 | 1))
  }

  /** Like the firmware: a connected half fetches a new configuration shortly. */
  syncDelay = 400
  private syncHalf(i: 0 | 1) {
    const half = this.halves[i]
    if (!half.info || half.link !== Link.UP || half.info.cfg_crc === this.info.cfg_crc) return
    setTimeout(() => {
      if (!half.info || half.link !== Link.UP) return
      half.info.cfg_crc = this.info.cfg_crc
      this.deliver(encodeEvent('EVT_INFO', encodeInfo(half.info)))
      this.maybeEmitStatus()
    }, this.syncDelay)
  }

  /** Change a half and send EVT_STATUS like the dongle does. */
  setHalf(i: 0 | 1, patch: Partial<MockHalf>) {
    Object.assign(this.halves[i], patch)
    const info = this.halves[i].info
    if (patch.info && info)
      setTimeout(() => this.deliver(encodeEvent('EVT_INFO', encodeInfo(info))), this.latency)
    this.maybeEmitStatus()
    if (patch.link === Link.UP) this.syncHalf(i)
  }

  receive(report: Uint8Array) {
    const req = decodeRequest(report)
    let out: Uint8Array
    if (!req.ok) {
      out = encodeResponse(req.seq, req.cmd, req.status)
    } else {
      this.log.push({ cmd: req.cmd, args: req.args })
      const h = this.handlers[req.cmd]
      let r: { status: StatusName; payload?: number[] }
      if (this.failNext?.cmd === req.cmd) {
        r = { status: this.failNext.status }
        this.failNext = null
      } else r = h ? h(req.args) : { status: 'UNKNOWN_CMD' }
      out = encodeResponse(req.seq, Cmd[req.cmd], r.status, r.payload ?? [])
    }
    setTimeout(() => this.deliver(out), this.latency)
  }

  subscribe(cb: (r: Uint8Array) => void) {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  private deliver(r: Uint8Array) {
    this.listeners.forEach((cb) => cb(r))
  }

  private maybeEmitStatus() {
    const s = this.status()
    const key = JSON.stringify({ ...s, half: s.half.map((h) => ({ ...h, rssi: 0 })) })
    if (key === this.lastStatus) return
    this.lastStatus = key
    setTimeout(() => this.deliver(encodeEvent('EVT_STATUS', encodeStatus(s))), this.latency)
  }

  private startLive() {
    let tick = 0
    this.lastStatus = ''
    this.timer = setInterval(() => {
      tick++
      for (const h of this.halves) {
        if (h.link !== Link.UP) continue
        h.rssi = Math.max(-80, Math.min(-38, h.rssi + Math.round((Math.random() - 0.5) * 4)))
      }
      // slow drain on the left, charge on the right
      if (tick % 20 === 0) {
        const [l, r] = this.halves
        if (l.battery > 5) l.battery--
        if (r.power & PowerFlag.CHARGING) {
          r.battery = Math.min(100, r.battery + 1)
          if (r.battery === 100) r.power = PowerFlag.USB | PowerFlag.CHARGED
        }
      }
      this.maybeEmitStatus()
    }, 500)
  }
}

const EMPTY_INFO: Info = {
  target: 0,
  present: 0,
  proto: 0,
  hw: 0,
  caps: 0,
  cfg_crc: 0,
  version: '',
  device_id: '0000000000000000',
}

export class MockTransport implements Transport {
  readonly name = 'axis57 (demo)'
  readonly dongle: MockDongle
  private unsubs: (() => void)[] = []
  constructor(dongle: MockDongle) {
    this.dongle = dongle
  }
  async send(report: Uint8Array) {
    this.dongle.receive(report)
  }
  onReport(cb: (r: Uint8Array) => void) {
    const u = this.dongle.subscribe(cb)
    this.unsubs.push(u)
    return u
  }
  async close() {
    this.unsubs.forEach((u) => u())
    this.unsubs = []
    this.dongle.stop()
  }
}
