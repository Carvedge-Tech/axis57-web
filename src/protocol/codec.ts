/**
 * Encode requests and decode responses / events of the configuration
 * protocol (axis57-fw docs/CONFIG_PROTOCOL.md). Field names follow the
 * protocol document.
 */
import {
  BOOT_MAGIC,
  Cmd,
  DEVID_LEN,
  Evt,
  KM_MAX,
  PROTOCOL_VERSION,
  REPORT_LEN,
  REQ_HDR,
  REQ_MAX,
  RSP_FLAG,
  RSP_HDR,
  RSP_MAX,
  Status,
  VERSION_LEN,
  nameOf,
  type CmdName,
  type EvtName,
  type StatusName,
} from './constants'

export interface Binding {
  type: number
  p1: number
  p2: number
}

export interface Info {
  target: number
  present: number
  proto: number
  hw: number
  caps: number
  cfg_crc: number
  version: string
  device_id: string // hex
}

export interface HalfStatus {
  link: number
  battery: number
  power: number
  sync: number
  rssi: number
}

export interface StatusMsg {
  flags: number
  mac: number
  cfg_crc: number
  half: [HalfStatus, HalfStatus]
  ble_mac: [number, number, number]
  /** Channel.*; null from firmware before the BLE topology. */
  channel: number | null
  /** Link.*: the left half's link to the 2.4G dongle; null: unknown. */
  dongle: number | null
  /** Via.*; null: an old ESB dongle. */
  via: number | null
  /** Selected wireless slot 0..9 (0xff unknown); null: firmware without slots. */
  slot: number | null
  /** Wireless slots of the left half; null / 0: firmware without slots. */
  nslots: number | null
}

export interface Slot {
  type: number // SlotType.*
  flags: number // SlotFlag.*
  link: number // Link.*
  mac: number // MacState.*, MAC_UNKNOWN
}

export interface Slots {
  n: number
  max_dongles: number
  bt_mask: number
  cur: number
  slots: Slot[]
  /** Slot of the last SLOT_BIND (BIND_NONE) and BindState.*; null: firmware before the binding. */
  bind_slot: number | null
  bind_state: number | null
}

/** A dongle's LE Secure Connections OOB data (DONGLE_PAIR -> SLOT_BIND). */
export interface Oob {
  addr_type: number
  addr: string // hex, 6 bytes as on the air (little endian)
  r: string // hex, 16 bytes
  c: string // hex, 16 bytes
}

export interface SettingValue {
  id: number
  value: number
}

export interface Locks {
  layer: number
  exists: bigint
  locked: bigint
}

export interface KeymapChunk {
  layer: number
  start: number
  count: number
  bindings: Binding[]
}

export interface ErrorLoc {
  layer: number
  pos: number
}

export interface KeyEvent {
  pos: number
  pressed: number
  layers: number
}

/** Request arguments per command. */
export interface RequestArgs {
  GET_INFO: { target: number }
  GET_STATUS: Record<string, never>
  GET_DIAGNOSTICS: Record<string, never>
  GET_LOCAL: Record<string, never>
  SET_RADIO_POLICY: { policy: number }
  IDENTIFY: { target: number }
  BOOTLOADER: { target: number; magic?: number }
  GET_SETTINGS: Record<string, never>
  SET_SETTING: { id: number; value: number }
  RESET_SETTINGS: Record<string, never>
  SET_MAC: { target: number; state: number }
  GET_SLOTS: Record<string, never>
  SET_SLOT_TYPE: { slot: number; type: number }
  DONGLE_PAIR: { seconds: number }
  DONGLE_UNBIND: Record<string, never>
  SLOT_BIND: { slot: number } & Oob
  GET_LOCKS: { layer: number }
  KEYMAP_READ: { layer: number; start: number; count: number }
  KEYMAP_WRITE: { layer: number; start: number; count?: number; bindings: Binding[] }
  KEYMAP_COMMIT: Record<string, never>
  KEYMAP_DISCARD: Record<string, never>
  MAC_RESET: Record<string, never>
  KEYMAP_RESET: Record<string, never>
  KEY_EVENTS: { on: number | boolean }
  MIC_TEST: { on: number | boolean; seconds?: number }
}

/** Response payload per command (status OK). */
export interface ResponsePayload {
  GET_INFO: Info
  GET_STATUS: StatusMsg
  GET_DIAGNOSTICS: Uint8Array
  GET_LOCAL: { role: number; setId: number; version: string }
  SET_RADIO_POLICY: Record<string, never>
  IDENTIFY: Record<string, never>
  BOOTLOADER: Record<string, never>
  GET_SETTINGS: { settings: SettingValue[] }
  SET_SETTING: SettingValue
  RESET_SETTINGS: Record<string, never>
  SET_MAC: Record<string, never>
  GET_SLOTS: Slots
  SET_SLOT_TYPE: Record<string, never>
  DONGLE_PAIR: { bound: number } & Oob
  DONGLE_UNBIND: Record<string, never>
  SLOT_BIND: Record<string, never>
  GET_LOCKS: Locks
  KEYMAP_READ: KeymapChunk
  KEYMAP_WRITE: Record<string, never>
  KEYMAP_COMMIT: { cfg_crc: number }
  KEYMAP_DISCARD: Record<string, never>
  MAC_RESET: { cfg_crc: number }
  KEYMAP_RESET: { cfg_crc: number }
  KEY_EVENTS: Record<string, never>
  MIC_TEST: Record<string, never>
}

export interface EventPayload {
  EVT_STATUS: StatusMsg
  EVT_KEY: KeyEvent
  EVT_INFO: Info
}

export type Response = {
  [C in CmdName]: {
    kind: 'response'
    seq: number
    cmd: C
    status: StatusName
    payload: ResponsePayload[C] | null // null when status != OK
    error: ErrorLoc | null // KEYMAP_WRITE / KEYMAP_COMMIT failures
  }
}[CmdName]

/** Response to a command this codec does not know (UNKNOWN_CMD from newer hosts...). */
export interface RawResponse {
  kind: 'response'
  seq: number
  cmd: number
  status: StatusName
  payload: null
  error: null
}

export type DeviceEvent = {
  [E in EvtName]: { kind: 'event'; event: E; payload: EventPayload[E] }
}[EvtName]

export type Decoded = Response | RawResponse | DeviceEvent

export class ProtocolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ProtocolError'
  }
}

// ---- byte helpers ---------------------------------------------------------

class Writer {
  private buf: number[] = []
  u8(v: number) {
    this.buf.push(v & 0xff)
    return this
  }
  u16(v: number) {
    return this.u8(v).u8(v >>> 8)
  }
  u32(v: number) {
    return this.u16(v & 0xffff).u16(v >>> 16)
  }
  binding(b: Binding) {
    return this.u8(b.type).u8(b.p1).u16(b.p2)
  }
  hex(h: string, n: number) {
    if (!/^[0-9a-f]*$/i.test(h) || h.length !== 2 * n) throw new ProtocolError(`${n} hex bytes`)
    for (let i = 0; i < n; i++) this.u8(parseInt(h.slice(2 * i, 2 * i + 2), 16))
    return this
  }
  bytes() {
    return this.buf
  }
}

class Reader {
  private off = 0
  private readonly d: Uint8Array
  private readonly end: number
  constructor(d: Uint8Array, end: number) {
    this.d = d
    this.end = end
  }
  remaining() {
    return this.end - this.off
  }
  private need(n: number) {
    if (this.off + n > this.end) throw new ProtocolError('payload too short')
  }
  u8() {
    this.need(1)
    return this.d[this.off++]
  }
  i8() {
    const v = this.u8()
    return v >= 0x80 ? v - 0x100 : v
  }
  u16() {
    const lo = this.u8()
    return lo | (this.u8() << 8)
  }
  u32() {
    const lo = this.u16()
    return (lo | (this.u16() << 16)) >>> 0
  }
  u64() {
    const lo = BigInt(this.u32())
    return lo | (BigInt(this.u32()) << 32n)
  }
  raw(n: number) {
    this.need(n)
    const v = this.d.subarray(this.off, this.off + n)
    this.off += n
    return v
  }
  binding(): Binding {
    return { type: this.u8(), p1: this.u8(), p2: this.u16() }
  }
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')

// ---- requests ---------------------------------------------------------------

function args<C extends CmdName>(cmd: C, a: RequestArgs[C]): number[] {
  const w = new Writer()
  const x = a as Record<string, unknown>
  switch (cmd) {
    case 'GET_INFO':
    case 'IDENTIFY':
      w.u8(x.target as number)
      break
    case 'BOOTLOADER':
      w.u8(x.target as number).u32((x.magic as number | undefined) ?? BOOT_MAGIC)
      break
    case 'SET_RADIO_POLICY':
      w.u8(x.policy as number)
      break
    case 'SET_SETTING':
      w.u8(x.id as number).u16(x.value as number)
      break
    case 'SET_MAC':
      w.u8(x.target as number).u8(x.state as number)
      break
    case 'SET_SLOT_TYPE':
      w.u8(x.slot as number).u8(x.type as number)
      break
    case 'DONGLE_PAIR':
      w.u8(x.seconds as number)
      break
    case 'SLOT_BIND':
      w.u8(x.slot as number)
        .u8(x.addr_type as number)
        .hex(x.addr as string, 6)
        .hex(x.r as string, 16)
        .hex(x.c as string, 16)
      break
    case 'GET_LOCKS':
      w.u8(x.layer as number)
      break
    case 'KEYMAP_READ':
      w.u8(x.layer as number)
        .u8(x.start as number)
        .u8(x.count as number)
      break
    case 'KEYMAP_WRITE': {
      const bindings = x.bindings as Binding[]
      if (bindings.length < 1 || bindings.length > KM_MAX) throw new ProtocolError('1..14 bindings')
      w.u8(x.layer as number)
        .u8(x.start as number)
        .u8(bindings.length)
      bindings.forEach((b) => w.binding(b))
      break
    }
    case 'KEY_EVENTS':
      w.u8(Number(x.on))
      break
    case 'MIC_TEST':
      w.u8(Number(x.on)).u8((x.seconds as number | undefined) ?? 0)
      break
    default:
      break
  }
  return w.bytes()
}

/** A 64-byte output report. */
export function encodeRequest<C extends CmdName>(seq: number, cmd: C, a: RequestArgs[C]): Uint8Array {
  const payload = args(cmd, a)
  if (payload.length > REQ_MAX) throw new ProtocolError('payload too long')
  const out = new Uint8Array(REPORT_LEN)
  out.set([PROTOCOL_VERSION, seq & 0xff, Cmd[cmd], payload.length])
  out.set(payload, REQ_HDR)
  return out
}

// ---- responses / events --------------------------------------------------------

function info(r: Reader): Info {
  const target = r.u8()
  const present = r.u8()
  const proto = r.u8()
  const hw = r.u8()
  const caps = r.u16()
  const cfg_crc = r.u32()
  const v = r.raw(VERSION_LEN)
  const nul = v.indexOf(0)
  const version = String.fromCharCode(...(nul < 0 ? v : v.subarray(0, nul)))
  const device_id = hex(r.raw(DEVID_LEN))
  return { target, present, proto, hw, caps, cfg_crc, version, device_id }
}

function half(r: Reader): HalfStatus {
  return { link: r.u8(), battery: r.u8(), power: r.u8(), sync: r.u8(), rssi: r.i8() }
}

function status(r: Reader): StatusMsg {
  const flags = r.u8()
  const mac = r.u8()
  const cfg_crc = r.u32()
  const h: [HalfStatus, HalfStatus] = [half(r), half(r)]
  const ble_mac: [number, number, number] = [r.u8(), r.u8(), r.u8()]
  // appended by the BLE topology firmware, then by the wireless slots
  const more = r.remaining() >= 3
  const channel = more ? r.u8() : null
  const dongle = more ? r.u8() : null
  const via = more ? r.u8() : null
  const slots = r.remaining() >= 2
  const slot = slots ? r.u8() : null
  const nslots = slots ? r.u8() : null
  return { flags, mac, cfg_crc, half: h, ble_mac, channel, dongle, via, slot, nslots }
}

function oob(r: Reader): Oob {
  return { addr_type: r.u8(), addr: hex(r.raw(6)), r: hex(r.raw(16)), c: hex(r.raw(16)) }
}

function chunk(r: Reader): KeymapChunk {
  const layer = r.u8()
  const start = r.u8()
  const count = r.u8()
  if (count > KM_MAX) throw new ProtocolError('too many bindings')
  return { layer, start, count, bindings: Array.from({ length: count }, () => r.binding()) }
}

function responsePayload(cmd: CmdName, r: Reader): ResponsePayload[CmdName] {
  switch (cmd) {
    case 'GET_INFO':
      return info(r)
    case 'GET_STATUS':
      return status(r)
    case 'GET_DIAGNOSTICS':
      return r.raw(r.remaining())
    case 'GET_LOCAL': {
      const role = r.u8()
      const setId = r.u32()
      const version = String.fromCharCode(...r.raw(r.remaining()))
      return { role, setId, version }
    }
    case 'GET_SETTINGS': {
      const n = r.u8()
      return { settings: Array.from({ length: n }, () => ({ id: r.u8(), value: r.u16() })) }
    }
    case 'SET_SETTING':
      return { id: r.u8(), value: r.u16() }
    case 'GET_LOCKS':
      return { layer: r.u8(), exists: r.u64(), locked: r.u64() }
    case 'GET_SLOTS': {
      const n = r.u8()
      const max_dongles = r.u8()
      const bt_mask = r.u16()
      const cur = r.u8()
      const slots = Array.from({ length: n }, () => ({
        type: r.u8(),
        flags: r.u8(),
        link: r.u8(),
        mac: r.u8(),
      }))
      const more = r.remaining() >= 2
      const bind_slot = more ? r.u8() : null
      const bind_state = more ? r.u8() : null
      return { n, max_dongles, bt_mask, cur, slots, bind_slot, bind_state }
    }
    case 'DONGLE_PAIR':
      return { bound: r.u8(), ...oob(r) }
    case 'KEYMAP_READ':
      return chunk(r)
    case 'KEYMAP_COMMIT':
    case 'MAC_RESET':
    case 'KEYMAP_RESET':
      return { cfg_crc: r.u32() }
    default:
      return {}
  }
}

function eventPayload(evt: EvtName, r: Reader): EventPayload[EvtName] {
  switch (evt) {
    case 'EVT_STATUS':
      return status(r)
    case 'EVT_KEY':
      return { pos: r.u8(), pressed: r.u8(), layers: r.u8() }
    case 'EVT_INFO':
      return info(r)
  }
}

/** Decode a 64-byte input report (or a shorter message without padding). */
export function decodeReport(data: Uint8Array | DataView): Decoded {
  const d = data instanceof DataView ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : data
  if (d.length < RSP_HDR) throw new ProtocolError('report too short')
  if (d[0] !== PROTOCOL_VERSION) throw new ProtocolError(`protocol version ${d[0]}`)
  const [, seq, code, st, len] = d
  if (len > RSP_MAX || RSP_HDR + len > d.length) throw new ProtocolError('bad length')
  const r = new Reader(d.subarray(0, RSP_HDR + len), RSP_HDR + len)
  r.raw(RSP_HDR)
  const statusName = nameOf(Status, st) ?? ('NOT_SUPPORTED' as StatusName)

  if (code & RSP_FLAG) {
    const cmd = nameOf(Cmd, code & ~RSP_FLAG)
    if (!cmd)
      return { kind: 'response', seq, cmd: code & ~RSP_FLAG, status: statusName, payload: null, error: null }
    if (st !== Status.OK) {
      const withLoc = (cmd === 'KEYMAP_WRITE' || cmd === 'KEYMAP_COMMIT') && len >= 2
      const error = withLoc ? { layer: r.u8(), pos: r.u8() } : null
      return { kind: 'response', seq, cmd, status: statusName, payload: null, error } as Response
    }
    return {
      kind: 'response',
      seq,
      cmd,
      status: statusName,
      payload: responsePayload(cmd, r),
      error: null,
    } as Response
  }
  const evt = nameOf(Evt, code)
  if (!evt) throw new ProtocolError(`unknown code 0x${code.toString(16)}`)
  return { kind: 'event', event: evt, payload: eventPayload(evt, r) } as DeviceEvent
}
