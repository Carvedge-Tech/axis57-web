/**
 * Device side of the protocol: decode requests, encode responses and
 * events. Used by the mock dongle (development, demo mode, e2e tests) and
 * checked against the same vectors as the firmware, so the mock speaks
 * exactly what the dongle speaks.
 */
import type {
  Binding,
  Info,
  KeyEvent,
  KeymapChunk,
  Locks,
  Oob,
  SettingValue,
  Slots,
  StatusMsg,
} from './codec'
import {
  Cmd,
  DEVID_LEN,
  Evt,
  KM_MAX,
  PROTOCOL_VERSION,
  REPORT_LEN,
  REQ_HDR,
  REQ_MAX,
  RSP_FLAG,
  RSP_MAX,
  Status,
  VERSION_LEN,
  BOOT_MAGIC,
  nameOf,
  type CmdName,
  type EvtName,
  type StatusName,
} from './constants'

export type DecodedRequest =
  | { ok: true; seq: number; cmd: CmdName; args: Record<string, unknown> }
  | { ok: false; seq: number; cmd: number; status: StatusName }

const FIXED_LEN: Partial<Record<CmdName, number>> = {
  GET_STATUS: 0,
  GET_DIAGNOSTICS: 0,
  GET_LOCAL: 0,
  SET_RADIO_POLICY: 1,
  GET_SETTINGS: 0,
  RESET_SETTINGS: 0,
  KEYMAP_COMMIT: 0,
  KEYMAP_DISCARD: 0,
  MAC_RESET: 0,
  KEYMAP_RESET: 0,
  GET_INFO: 1,
  IDENTIFY: 1,
  GET_LOCKS: 1,
  KEY_EVENTS: 1,
  GET_SLOTS: 0,
  DONGLE_UNBIND: 0,
  DONGLE_PAIR: 1,
  SLOT_BIND: 40,
  SET_MAC: 2,
  MIC_TEST: 2,
  SET_SLOT_TYPE: 2,
  SET_SETTING: 3,
  KEYMAP_READ: 3,
  BOOTLOADER: 5,
}

const hx = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const oobOf = (p: Uint8Array): Oob => ({
  addr_type: p[0],
  addr: hx(p.subarray(1, 7)),
  r: hx(p.subarray(7, 23)),
  c: hx(p.subarray(23, 39)),
})
const u16 = (d: Uint8Array, o: number) => d[o] | (d[o + 1] << 8)
const u32 = (d: Uint8Array, o: number) => (u16(d, o) | (u16(d, o + 2) << 16)) >>> 0

export function decodeRequest(d: Uint8Array): DecodedRequest {
  const seq = d.length >= 3 ? d[1] : 0
  const code = d.length >= 3 ? d[2] : 0
  const fail = (status: StatusName): DecodedRequest => ({ ok: false, seq, cmd: code, status })
  if (d.length >= 1 && d[0] !== PROTOCOL_VERSION) return fail('BAD_VERSION')
  if (d.length < REQ_HDR) return fail('BAD_LENGTH')
  const len = d[3]
  if (len > REQ_MAX || REQ_HDR + len > d.length) return fail('BAD_LENGTH')
  const cmd = nameOf(Cmd, code)
  if (!cmd) return fail('UNKNOWN_CMD')
  const p = d.subarray(REQ_HDR, REQ_HDR + len)
  const want = FIXED_LEN[cmd]
  if (want !== undefined && len !== want) return fail('BAD_LENGTH')

  const ok = (args: Record<string, unknown>): DecodedRequest => ({ ok: true, seq, cmd, args })
  switch (cmd) {
    case 'GET_INFO':
    case 'IDENTIFY':
      return ok({ target: p[0] })
    case 'BOOTLOADER': {
      const magic = u32(p, 1)
      return magic === BOOT_MAGIC ? ok({ target: p[0], magic }) : fail('BAD_ARG')
    }
    case 'SET_RADIO_POLICY':
      return ok({ policy: p[0] })
    case 'SET_SETTING':
      return ok({ id: p[0], value: u16(p, 1) })
    case 'SET_MAC':
      return ok({ target: p[0], state: p[1] })
    case 'SET_SLOT_TYPE':
      return ok({ slot: p[0], type: p[1] })
    case 'DONGLE_PAIR':
      return p[0] > 120 ? fail('BAD_ARG') : ok({ seconds: p[0] })
    case 'SLOT_BIND':
      return ok({ slot: p[0], ...oobOf(p.subarray(1)) })
    case 'GET_LOCKS':
      return ok({ layer: p[0] })
    case 'KEY_EVENTS':
      return ok({ on: p[0] })
    case 'MIC_TEST':
      return ok({ on: p[0], seconds: p[1] })
    case 'KEYMAP_READ':
      if (p[2] === 0 || p[2] > KM_MAX) return fail('BAD_ARG')
      return ok({ layer: p[0], start: p[1], count: p[2] })
    case 'KEYMAP_WRITE': {
      if (len < 3) return fail('BAD_LENGTH')
      const count = p[2]
      if (len !== 3 + 4 * count) return fail('BAD_LENGTH')
      if (count === 0 || count > KM_MAX) return fail('BAD_ARG')
      const bindings: Binding[] = Array.from({ length: count }, (_, i) => {
        const o = 3 + 4 * i
        return { type: p[o], p1: p[o + 1], p2: u16(p, o + 2) }
      })
      return ok({ layer: p[0], start: p[1], count, bindings })
    }
    default:
      return ok({})
  }
}

// ---- encoding -------------------------------------------------------------------

class W {
  b: number[] = []
  u8(v: number) {
    this.b.push(v & 0xff)
    return this
  }
  u16(v: number) {
    return this.u8(v).u8(v >>> 8)
  }
  u32(v: number) {
    return this.u16(v & 0xffff).u16(v >>> 16)
  }
  u64(v: bigint) {
    return this.u32(Number(v & 0xffffffffn)).u32(Number((v >> 32n) & 0xffffffffn))
  }
}

export function encodeInfo(i: Info): number[] {
  const w = new W().u8(i.target).u8(i.present).u8(i.proto).u8(i.hw).u16(i.caps).u32(i.cfg_crc)
  const v = Array.from(i.version.slice(0, VERSION_LEN), (c) => c.charCodeAt(0) & 0x7f)
  for (let k = 0; k < VERSION_LEN; k++) w.u8(v[k] ?? 0)
  const id = i.device_id.padEnd(DEVID_LEN * 2, '0')
  for (let k = 0; k < DEVID_LEN; k++) w.u8(parseInt(id.slice(2 * k, 2 * k + 2), 16))
  return w.b
}

export function encodeStatus(s: StatusMsg): number[] {
  const w = new W().u8(s.flags).u8(s.mac).u32(s.cfg_crc)
  for (const h of s.half) w.u8(h.link).u8(h.battery).u8(h.power).u8(h.sync).u8(h.rssi)
  s.ble_mac.forEach((m) => w.u8(m))
  if (s.channel !== null)
    w.u8(s.channel)
      .u8(s.dongle ?? 1)
      .u8(s.via ?? 0)
  if (s.channel !== null && s.slot !== null) w.u8(s.slot).u8(s.nslots ?? 0)
  return w.b
}

export function encodeSettings(list: SettingValue[]): number[] {
  const w = new W().u8(list.length)
  list.forEach((s) => w.u8(s.id).u16(s.value))
  return w.b
}

export function encodeSlots(m: Slots): number[] {
  const w = new W().u8(m.slots.length).u8(m.max_dongles).u16(m.bt_mask).u8(m.cur)
  m.slots.forEach((s) => w.u8(s.type).u8(s.flags).u8(s.link).u8(s.mac))
  if (m.bind_slot !== null) w.u8(m.bind_slot).u8(m.bind_state ?? 0)
  return w.b
}

const unhex = (h: string) =>
  Array.from({ length: h.length / 2 }, (_, i) => parseInt(h.slice(2 * i, 2 * i + 2), 16))

export function encodePair(bound: number, o: Oob): number[] {
  return [bound, o.addr_type, ...unhex(o.addr), ...unhex(o.r), ...unhex(o.c)]
}

export const encodeSetting = (s: SettingValue) => new W().u8(s.id).u16(s.value).b
export const encodeLocks = (l: Locks) => new W().u8(l.layer).u64(l.exists).u64(l.locked).b
export const encodeCrc = (crc: number) => new W().u32(crc).b
export const encodeErrLoc = (layer: number, pos: number) => [layer & 0xff, pos & 0xff]
export const encodeKeyEvent = (e: KeyEvent) => [e.pos, e.pressed, e.layers]

export function encodeKeymap(c: KeymapChunk): number[] {
  const w = new W().u8(c.layer).u8(c.start).u8(c.bindings.length)
  c.bindings.forEach((b) => w.u8(b.type).u8(b.p1).u16(b.p2))
  return w.b
}

function report(seq: number, code: number, status: number, payload: number[]): Uint8Array {
  const out = new Uint8Array(REPORT_LEN)
  const n = Math.min(payload.length, RSP_MAX)
  out.set([PROTOCOL_VERSION, seq & 0xff, code, status, n])
  out.set(payload.slice(0, n), 5)
  return out
}

export function encodeResponse(seq: number, cmd: number, status: StatusName, payload: number[] = []) {
  return report(seq, (cmd | RSP_FLAG) & 0xff, Status[status], payload)
}

export function encodeEvent(evt: EvtName, payload: number[]) {
  return report(0, Evt[evt], 0, payload)
}
