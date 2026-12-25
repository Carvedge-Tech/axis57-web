/**
 * A simulated dongle (and halves) speaking the real protocol, byte for byte.
 * Used by the demo mode, during development without hardware, and by the
 * component / e2e tests.
 */
import type { Binding, Info, Oob, Slot, StatusMsg } from '@/protocol/codec'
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
  BindingType,
  Setting,
  Sync,
  Target,
  Channel,
  Via,
  SLOTS_MAX,
  SlotFlag,
  SlotType,
  BindState,
  BIND_NONE,
  type CmdName,
  type StatusName,
} from '@/protocol/constants'
import {
  decodeRequest,
  encodeEvent,
  encodeInfo,
  encodeCrc,
  encodeErrLoc,
  encodeKeyEvent,
  encodeKeymap,
  encodeLocks,
  encodeResponse,
  encodeSetting,
  encodeSettings,
  encodeSlots,
  encodePair,
  encodeStatus,
} from '@/protocol/device-codec'
import { DEFAULT_SETTINGS, SETTINGS, settingValid, type SettingValues } from '@/protocol/settings'
import { configCrc } from '@/keys/blob'
import { DEFAULT_KEYMAP } from '@/keys/default-keymap'
import { EXISTS_MASK, checkBinding, lockedMask } from '@/keys/rules'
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
  /** Left half firmware before the wireless slots (no GET_SLOTS). */
  noSlots?: boolean
  /** dongle slots the keyboard holds at once (firmware: 9; older: 1) */
  maxDongles?: number
  /** Firmware that reports only settings 1..8 and rejects newer ids. */
  oldSettings?: boolean
  /** Dongle slots (index -> link) instead of the default (slot 4, connected); others Bluetooth. */
  dongles?: Record<number, number>
  /** Simulate battery drain and RSSI changes. */
  live?: boolean
  /** The board on USB (status via): default the dongle. */
  via?: number
}

type Handler = (args: Record<string, unknown>) => { status: StatusName; payload?: number[] }

export class MockDongle {
  readonly info: Info = {
    target: Target.DONGLE,
    present: 1,
    proto: PROTOCOL_VERSION,
    hw: Hw.DONGLE,
    caps: Cap.SETTINGS | Cap.KEYMAP | Cap.KEY_EVENTS | Cap.MIC_TEST | Cap.SYNC,
    cfg_crc: DEFAULT_CRC,
    version: 'v0.2.0',
    device_id: 'a57d0e1e00c0ffee',
  }
  readonly halves: [MockHalf, MockHalf]
  radioPolicy = 0
  private started = Date.now()
  flags: number = StatusFlag.HOST_UP
  mac = 0
  /** Where the keyboard types, the left half's 2.4G link, how the page is connected. */
  channel: number = Channel.DONGLE
  dongleLink: number = Link.UP
  via: number = Via.DONGLE
  bleMac: [number, number, number] = [0, 1, 0]
  /** Wireless slots of the left half (as lib/slots): 1-3 BT, 4 the dongle, 5-10 BT. */
  slots: Slot[] = Array.from({ length: SLOTS_MAX }, (_, i) =>
    i === 3
      ? { type: SlotType.DONGLE, flags: 0, link: Link.UP, mac: 2 }
      : {
          type: SlotType.BT,
          flags: 0,
          link: i === 0 ? Link.UP : i === 1 ? Link.OFFLINE : Link.UNPAIRED,
          mac: 0,
        },
  )
  slotCur = 3
  maxDongles = 9 // axis57-fw hub_proto.conf (Task 9)
  bindSlot: number = BIND_NONE
  bindState: number = BindState.IDLE
  /** Dongles in reach for SLOT_BIND (demo / tests). */
  nearby: MockPairDongle[] = []
  /** Time the demo binding takes per step (ms). */
  bindStepMs = 300
  readonly noSlots: boolean
  readonly oldSettings: boolean
  settings: SettingValues = { ...DEFAULT_SETTINGS }
  macMap = defaultMacMap()
  private stagingMac = false
  keymap: Binding[][] = cloneMap(DEFAULT_KEYMAP)
  /** KEYMAP_WRITE target until KEYMAP_COMMIT, like the firmware. */
  staging: Binding[][] | null = null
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
    if (opts.via !== undefined) this.via = opts.via
    this.noSlots = !!opts.noSlots
    this.oldSettings = !!opts.oldSettings
    if (opts.maxDongles !== undefined) this.maxDongles = opts.maxDongles
    if (opts.dongles) {
      const d = opts.dongles
      this.slots = this.slots.map((s, i) =>
        i in d
          ? { type: SlotType.DONGLE, flags: SlotFlag.BOUND, link: d[i], mac: 2 }
          : s.type === SlotType.DONGLE
            ? { type: SlotType.BT, flags: 0, link: Link.UNPAIRED, mac: 0 }
            : s,
      )
    }
    const halfInfo = (target: number, hw: number, caps: number, crc = DEFAULT_CRC): Info => ({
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
          : halfInfo(
              Target.LEFT,
              Hw.LEFT,
              HalfCap.SYNC | HalfCap.BLE_MAC | HalfCap.MIC | (opts.noSlots ? 0 : HalfCap.SLOTS),
            ),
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
      GET_DIAGNOSTICS: () => {
        if (this.oldSettings) return { status: 'UNKNOWN_CMD' }
        const d = new DataView(new ArrayBuffer(53))
        d.setUint8(0, 1)
        d.setUint8(1, this.flags & (StatusFlag.SAVING | StatusFlag.SAVE_ERR))
        d.setUint8(3, 1)
        d.setUint32(4, Math.floor((Date.now() - this.started) / 1000), true)
        d.setUint32(8, 8, true)
        d.setUint32(28, 4, true)
        d.setUint32(32, 1, true)
        d.setUint16(40, 3890, true)
        const bt = this.channel <= Channel.BT3
        if (bt) d.setUint32(42, 10000, true)
        const right = this.halves[1].link === Link.UP
        const hub = this.dongleLink === Link.UP
        d.setUint8(48, Number(right) + Number(hub) + Number(bt))
        d.setInt8(49, bt ? -55 : -128)
        d.setInt8(50, right ? -48 : -128)
        d.setInt8(51, hub ? -63 : -128)
        d.setUint8(52, this.radioPolicy)
        return { status: 'OK', payload: Array.from(new Uint8Array(d.buffer)) }
      },
      SET_RADIO_POLICY: ({ policy }) => {
        if (this.oldSettings) return { status: 'UNKNOWN_CMD' }
        if (Number(policy) > 2) return { status: 'BAD_ARG' }
        this.radioPolicy = Number(policy)
        return { status: 'OK' }
      },
      IDENTIFY: ({ target }) => {
        const t = target as number
        if (t > Target.RIGHT) return { status: 'BAD_ARG' }
        if (t === Target.DONGLE) return { status: 'NOT_SUPPORTED' } // dongles have no light
        if (t !== Target.DONGLE && this.halves[t - 1].link !== Link.UP) return { status: 'OFFLINE' }
        this.onIdentify?.(t)
        return { status: 'OK' }
      },
      GET_SETTINGS: () => ({
        status: 'OK',
        payload: encodeSettings(
          SETTINGS.filter((m) => !this.oldSettings || m.id <= Setting.LED_MAX_PCT).map((m) => ({
            id: m.id,
            value: this.settings[m.id],
          })),
        ),
      }),
      SET_SETTING: ({ id, value }) => {
        const i = id as number
        const v = value as number
        if ((this.oldSettings && i > Setting.LED_MAX_PCT) || !settingValid(i, v)) return { status: 'BAD_ARG' }
        this.settings[i] = v
        this.syncMicBindings()
        this.configChanged()
        return { status: 'OK', payload: encodeSetting({ id: i, value: v }) }
      },
      RESET_SETTINGS: () => {
        this.settings = { ...DEFAULT_SETTINGS }
        this.syncMicBindings()
        this.configChanged()
        return { status: 'OK' }
      },
      SET_MAC: ({ target, state }) => {
        const t = target as number
        const st = state as number
        if (st > 2 || t > (this.noSlots ? 3 : SLOTS_MAX)) return { status: 'BAD_ARG' }
        if (t === 0) this.mac = st
        else if (this.halves[0].link !== Link.UP) return { status: 'OFFLINE' }
        else if (!this.halves[0].info) return { status: 'NOT_SUPPORTED' }
        else if (!this.noSlots && this.slots[t - 1].type === SlotType.EMPTY)
          return { status: 'NOT_SUPPORTED' }
        else {
          if (this.slotCur === t - 1) this.mac = st
          if (t <= 3 && this.slots[t - 1].type === SlotType.BT) this.bleMac[t - 1] = st
          if (!this.noSlots) this.slots[t - 1].mac = st
        }
        this.maybeEmitStatus()
        return { status: 'OK' }
      },
      GET_SLOTS: () => {
        if (this.noSlots) return { status: 'UNKNOWN_CMD' }
        if (this.halves[0].link !== Link.UP) return { status: 'OFFLINE' }
        return {
          status: 'OK',
          payload: encodeSlots({
            n: SLOTS_MAX,
            max_dongles: this.maxDongles,
            bt_mask: (1 << SLOTS_MAX) - 1,
            cur: this.slotCur,
            slots: this.slots,
            bind_slot: this.bindSlot,
            bind_state: this.bindState,
          }),
        }
      },
      SLOT_BIND: (a) => {
        if (this.noSlots) return { status: 'UNKNOWN_CMD' }
        if (this.halves[0].link !== Link.UP) return { status: 'OFFLINE' }
        const slot = a.slot as number
        if (slot >= SLOTS_MAX || this.slots[slot].type !== SlotType.DONGLE || (a.addr_type as number) > 1)
          return { status: 'BAD_ARG' }
        if (this.bindState === BindState.CONNECTING || this.bindState === BindState.PAIRING)
          return { status: 'BUSY' }
        this.bindSlot = slot
        this.bindState = BindState.CONNECTING
        const oob = a as unknown as Oob
        setTimeout(() => {
          const d = this.nearby.find((x) => x.addr === oob.addr && x.windowOpen())
          if (!d) {
            this.bindState = BindState.FAILED // not found within the timeout (shortened)
            return
          }
          this.bindState = BindState.PAIRING
          setTimeout(() => {
            if (oob.c !== d.oob().c || oob.r !== d.oob().r) {
              this.bindState = BindState.FAILED
              return
            }
            d.bindTo('1ef7001122334455')
            this.markBound(slot)
            this.bindState = BindState.DONE
          }, this.bindStepMs)
        }, this.bindStepMs)
        return { status: 'OK' }
      },
      SET_SLOT_TYPE: ({ slot, type }) => {
        if (this.noSlots) return { status: 'UNKNOWN_CMD' }
        if (this.halves[0].link !== Link.UP) return { status: 'OFFLINE' }
        const i = slot as number
        const t = type as number
        if (i >= SLOTS_MAX || t > SlotType.DONGLE) return { status: 'BAD_ARG' }
        const old = this.slots[i]
        if (old.type === t) return { status: 'OK' }
        if (
          t === SlotType.DONGLE &&
          this.slots.filter((x) => x.type === SlotType.DONGLE).length >= this.maxDongles
        )
          return { status: 'FULL' }
        this.slots[i] = {
          type: t,
          flags: 0,
          link: t === SlotType.DONGLE ? Link.OFFLINE : Link.UNPAIRED,
          mac: t === SlotType.BT ? 0 : t === SlotType.DONGLE ? 2 : MAC_UNKNOWN,
        }
        if (i < 3) this.bleMac[i] = t === SlotType.BT ? 0 : MAC_UNKNOWN
        if (this.slots[this.slotCur].type === SlotType.EMPTY) {
          const f = this.slots.findIndex((x) => x.type !== SlotType.EMPTY)
          this.slotCur = f < 0 ? 0 : f
          this.channel = this.channelOf(this.slotCur)
        }
        this.maybeEmitStatus()
        return { status: 'OK' }
      },
      GET_LOCKS: ({ layer }) => {
        if (this.oldSettings && Number(layer) >= 128) return { status: 'BAD_ARG' }
        const mac = !!((layer as number) & 128)
        const l = (layer as number) & 127
        if (l > 3) return { status: 'BAD_ARG' }
        return {
          status: 'OK',
          payload: encodeLocks({ layer: mac ? l | 128 : l, exists: EXISTS_MASK, locked: lockedMask(l) }),
        }
      },
      KEYMAP_READ: ({ layer, start, count }) => {
        const mac = !!((layer as number) & 128)
        const l = (layer as number) & 127
        const st = start as number
        const n = count as number
        if (l > 3 || st + n > 60) return { status: 'BAD_ARG' }
        return {
          status: 'OK',
          payload: encodeKeymap({
            layer: mac ? l | 128 : l,
            start: st,
            count: n,
            bindings: (mac ? this.macMap : this.keymap)[l].slice(st, st + n),
          }),
        }
      },
      KEYMAP_WRITE: ({ layer, start, bindings }) => {
        const mac = !!((layer as number) & 128)
        const l = (layer as number) & 127
        const st = start as number
        const bs = bindings as Binding[]
        if (l > 3 || st + bs.length > 60) return { status: 'BAD_ARG' }
        if (this.staging && mac !== this.stagingMac) return { status: 'BUSY' }
        this.stagingMac = mac
        this.staging ??= cloneMap(mac ? this.macMap : this.keymap)
        for (let i = 0; i < bs.length; i++) {
          const r = checkBinding(l, st + i, bs[i], this.staging[l][st + i])
          if (r !== 'ok')
            return { status: r === 'locked' ? 'LOCKED' : 'BAD_ARG', payload: encodeErrLoc(l, st + i) }
        }
        bs.forEach((b, i) => (this.staging![l][st + i] = { ...b }))
        this.flags |= StatusFlag.KM_DIRTY
        return { status: 'OK' }
      },
      KEYMAP_COMMIT: () => {
        if (this.staging) {
          for (let l = 0; l <= 2; l++) this.staging[l][MIC_POS] = { ...this.keymap[l][MIC_POS] }
          if (this.stagingMac) this.macMap = this.staging
          else this.keymap = this.staging
          this.staging = null
          this.flags &= ~StatusFlag.KM_DIRTY
          this.configChanged()
        }
        return { status: 'OK', payload: encodeCrc(this.info.cfg_crc) }
      },
      KEYMAP_DISCARD: () => {
        this.staging = null
        this.flags &= ~StatusFlag.KM_DIRTY
        this.maybeEmitStatus()
        return { status: 'OK' }
      },
      KEY_EVENTS: ({ on }) => {
        this.keyEvents = !!on
        if (on) this.flags |= StatusFlag.KEY_EVENTS
        else this.flags &= ~StatusFlag.KEY_EVENTS
        this.maybeEmitStatus()
        return { status: 'OK' }
      },
      MIC_TEST: ({ on, seconds }) => {
        const secs = seconds as number
        if (!on) {
          this.micTest(false)
          return { status: 'OK' }
        }
        if (secs > 120) return { status: 'BAD_ARG' }
        if (this.halves[0].link !== Link.UP) return { status: 'OFFLINE' }
        this.micTest(true, (secs || 60) * 1000)
        return { status: 'OK' }
      },
      MAC_RESET: () => {
        this.staging = null
        this.flags &= ~StatusFlag.KM_DIRTY
        this.macMap = defaultMacMap()
        this.syncMicBindings()
        this.configChanged()
        return { status: 'OK', payload: encodeCrc(this.info.cfg_crc) }
      },
      KEYMAP_RESET: () => {
        this.staging = null
        this.flags &= ~StatusFlag.KM_DIRTY
        this.keymap = cloneMap(DEFAULT_KEYMAP)
        this.syncMicBindings()
        this.configChanged()
        return { status: 'OK', payload: encodeCrc(this.info.cfg_crc) }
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
    this.live = !!opts.live
    if (opts.live) this.startLive()
  }

  /** Status channel for a slot, as the firmware reports it. */
  channelOf(slot: number) {
    if (this.slots[slot]?.type === SlotType.DONGLE) return Channel.DONGLE
    return slot < 3 ? slot : Channel.UNKNOWN
  }

  /** The keyboard switched to wireless slot @p slot (a slot key, demo). */
  selectSlot(slot: number) {
    if (this.noSlots || this.slots[slot]?.type === SlotType.EMPTY) return
    this.slotCur = slot
    this.mac = this.slots[slot].mac
    this.channel = this.channelOf(slot)
    this.maybeEmitStatus()
  }

  /** Dongle slot @p slot is bound now (SLOT_BIND finished). */
  markBound(slot: number) {
    this.slots.forEach((x, i) => {
      if (i !== slot && x.type === SlotType.DONGLE) x.flags &= ~SlotFlag.BOUND
    })
    this.slots[slot] = { ...this.slots[slot], flags: SlotFlag.BOUND, link: Link.UP }
    this.maybeEmitStatus()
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
      channel: this.channel,
      dongle: this.dongleLink,
      via: this.via,
      slot: this.noSlots ? null : this.slotCur,
      nslots: this.noSlots ? null : SLOTS_MAX,
    }
  }

  /** New configuration CRC (a stand-in for the firmware's CRC-32) and its status event. */
  configChanged() {
    this.info.cfg_crc = configCrc(this.settings, this.keymap)
    this.maybeEmitStatus()
    this.halves.forEach((_, i) => this.syncHalf(i as 0 | 1))
  }

  /** Mic key bindings follow the hotkey settings (as ucfg_set). */
  private syncMicBindings() {
    const ids = [Setting.MIC_HOTKEY_BASE, Setting.MIC_HOTKEY_FN, Setting.MIC_HOTKEY_SYS]
    ids.forEach((id, l) => {
      const v = this.settings[id]
      this.macMap[l][MIC_POS] = this.keymap[l][MIC_POS] = {
        type: BindingType.MIC,
        p1: (v >> 8) & 0xff,
        p2: v & 0xff,
      }
    })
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
  private micTimer: ReturnType<typeof setTimeout> | null = null
  private micTest(on: boolean, ms = 0) {
    if (this.micTimer) clearTimeout(this.micTimer)
    this.micTimer = on ? setTimeout(() => this.micTest(false), ms) : null
    const bits = StatusFlag.MIC_TEST | StatusFlag.MIC_LIVE
    this.flags = on ? this.flags | bits : this.flags & ~bits
    this.maybeEmitStatus()
  }

  keyEvents = false
  private held = new Set<number>()

  /**
   * A key on a half went down / up: EVT_KEY like the dongle (layer mask
   * from the layer keys held, ADJ when FN and SYS both are).
   */
  pressKey(pos: number, pressed: boolean) {
    if (pressed) this.held.add(pos)
    else this.held.delete(pos)
    let layers = 1
    for (const p of this.held) {
      const b = this.keymap[0][p]
      if (b.type === BindingType.MO) layers |= 1 << b.p1
    }
    if ((layers & 0b110) === 0b110) layers |= 0b1000
    if (!this.keyEvents) return
    setTimeout(
      () => this.deliver(encodeEvent('EVT_KEY', encodeKeyEvent({ pos, pressed: pressed ? 1 : 0, layers }))),
      this.latency,
    )
  }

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

  /** In its bootloader (demo): gone until a firmware file is written. */
  inBootloader = false
  /** Stay in the bootloader after BOOTLOADER (an update is running) instead of coming back. */
  holdBootloader = false
  readonly live: boolean

  /** Demo update: @p target now runs @p version (null: unknown, keep). */
  flash(target: number, version: string | null) {
    if (target === Target.DONGLE) {
      if (version) this.info.version = version
      return
    }
    const h = this.halves[target - 1]
    setTimeout(() => {
      this.setHalf((target - 1) as 0 | 1, {
        link: Link.UP,
        info: h.info ? { ...h.info, version: version ?? h.info.version } : h.info,
      })
    }, 1200)
  }

  startLive() {
    if (this.timer) return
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

function defaultMacMap() {
  const map = cloneMap(DEFAULT_KEYMAP)
  for (const b of map.flat())
    if (b.type === BindingType.KEY) {
      b.p1 = (b.p1 & 0x66) | ((b.p1 & 0x11) << 3) | ((b.p1 & 0x88) >> 3)
      if ([224, 227, 228, 231].includes(b.p2)) b.p2 ^= 3
    }
  return map
}
const DEFAULT_CRC = configCrc(DEFAULT_SETTINGS, DEFAULT_KEYMAP)
const MIC_POS = 59
const cloneMap = (m: Binding[][]) => m.map((l) => l.map((b) => ({ ...b })))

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

/**
 * A second, new dongle for the pairing flow (demo / tests): answers
 * GET_INFO, DONGLE_PAIR and DONGLE_UNBIND for itself, like app/hub_dongle
 * without a left half.
 */
export class MockPairDongle {
  readonly addr: string
  readonly info: Info
  /** Device id of the keyboard it is bound to, or null. */
  boundTo: string | null = null
  private windowUntil = 0
  private readonly r: string
  private readonly c: string
  private listeners = new Set<(r: Uint8Array) => void>()
  readonly latency: number
  failNext: StatusName | null = null

  constructor(n = 1, latency = 1) {
    const h = (x: number) => x.toString(16).padStart(2, '0')
    this.addr = [0x10 + n, 0x22, 0x33, 0x44, 0x55, 0xc0 | n].map(h).join('')
    this.r = Array.from({ length: 16 }, (_, i) => h((i * 17 + n) & 0xff)).join('')
    this.c = Array.from({ length: 16 }, (_, i) => h((i * 29 + 3 * n) & 0xff)).join('')
    this.latency = latency
    this.info = {
      target: Target.DONGLE,
      present: 1,
      proto: PROTOCOL_VERSION,
      hw: Hw.DONGLE,
      caps: Cap.PAIR,
      cfg_crc: 0,
      version: 'v0.3.0',
      device_id: `d0d0${n.toString(16).padStart(12, '0')}`,
    }
  }

  windowOpen() {
    return Date.now() < this.windowUntil
  }
  oob(): Oob {
    return { addr_type: 1, addr: this.addr, r: this.r, c: this.c }
  }
  bindTo(keyboard: string) {
    this.boundTo = keyboard
    this.windowUntil = 0
  }

  receive(report: Uint8Array) {
    const req = decodeRequest(report)
    let out: Uint8Array
    if (!req.ok) out = encodeResponse(req.seq, req.cmd, req.status)
    else if (this.failNext) {
      out = encodeResponse(req.seq, Cmd[req.cmd], this.failNext)
      this.failNext = null
    } else if (req.cmd === 'GET_INFO')
      out =
        req.args.target === Target.DONGLE
          ? encodeResponse(req.seq, Cmd.GET_INFO, 'OK', encodeInfo(this.info))
          : encodeResponse(
              req.seq,
              Cmd.GET_INFO,
              'OK',
              encodeInfo({ ...EMPTY_INFO, target: req.args.target as number }),
            )
    else if (req.cmd === 'DONGLE_PAIR') {
      this.windowUntil = Date.now() + ((req.args.seconds as number) || 60) * 1000
      out = encodeResponse(req.seq, Cmd.DONGLE_PAIR, 'OK', encodePair(this.boundTo ? 1 : 0, this.oob()))
    } else if (req.cmd === 'DONGLE_UNBIND') {
      this.boundTo = null
      out = encodeResponse(req.seq, Cmd.DONGLE_UNBIND, 'OK')
    } else out = encodeResponse(req.seq, Cmd[req.cmd], 'OFFLINE')
    setTimeout(() => this.listeners.forEach((cb) => cb(out)), this.latency)
  }
  subscribe(cb: (r: Uint8Array) => void) {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }
  stop() {}
}

export class MockTransport implements Transport {
  readonly name = 'axis57 (demo)'
  readonly dongle: Pick<MockDongle, 'receive' | 'subscribe' | 'stop'>
  private unsubs: (() => void)[] = []
  constructor(dongle: Pick<MockDongle, 'receive' | 'subscribe' | 'stop'>) {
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
