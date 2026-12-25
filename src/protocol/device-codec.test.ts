import { describe, expect, it } from 'vitest'
import vectors from './__fixtures__/cfg_vectors.json'
import { decodeReport, type Info, type StatusMsg } from './codec'
import { Cmd, type CmdName } from './constants'
import {
  decodeRequest,
  encodeCrc,
  encodeErrLoc,
  encodeEvent,
  encodeInfo,
  encodeKeyEvent,
  encodeKeymap,
  encodeLocks,
  encodeResponse,
  encodeSetting,
  encodeSettings,
  encodeSlots,
  encodePair,
  encodeStatus,
} from './device-codec'

const bytes = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const pad = (h: string) => h.padEnd(128, '0')

/** Re-encode what the host decoder produced (so the decoder's model is the reference). */
function payloadBytes(cmd: string, p: unknown): number[] {
  switch (cmd) {
    case 'GET_INFO':
    case 'EVT_INFO':
      return encodeInfo(p as Info)
    case 'GET_STATUS':
    case 'EVT_STATUS':
      return encodeStatus(p as StatusMsg)
    case 'GET_SETTINGS':
      return encodeSettings((p as { settings: never }).settings)
    case 'SET_SETTING':
      return encodeSetting(p as never)
    case 'GET_LOCKS':
      return encodeLocks(p as never)
    case 'KEYMAP_READ':
      return encodeKeymap(p as never)
    case 'KEYMAP_COMMIT':
    case 'MAC_RESET':
    case 'KEYMAP_RESET':
      return encodeCrc((p as { cfg_crc: number }).cfg_crc)
    case 'EVT_KEY':
      return encodeKeyEvent(p as never)
    case 'GET_SLOTS':
      return encodeSlots(p as never)
    case 'DONGLE_PAIR': {
      const x = p as { bound: number } & Parameters<typeof encodePair>[1]
      return encodePair(x.bound, x)
    }
    default:
      return []
  }
}

describe('device: decode requests', () => {
  for (const v of vectors.requests) {
    it(v.name, () => {
      const d = decodeRequest(bytes(pad(v.hex)))
      expect(d).toEqual({ ok: true, seq: v.seq, cmd: v.cmd, args: v.args })
    })
  }
  for (const v of vectors.bad_requests) {
    it(`rejects ${v.name}`, () => {
      const d = decodeRequest(bytes(v.hex))
      expect(d.ok).toBe(false)
      if (!d.ok) expect(d.status).toBe(v.status)
    })
  }
})

describe('device: encode responses', () => {
  for (const v of vectors.responses) {
    it(v.name, () => {
      const host = decodeReport(bytes(v.hex))
      if (host.kind !== 'response') throw new Error('not a response')
      const code = typeof v.cmd === 'string' ? Cmd[v.cmd as CmdName] : v.cmd
      const body =
        v.status === 'OK'
          ? payloadBytes(v.cmd as string, host.payload)
          : host.error
            ? encodeErrLoc(host.error.layer, host.error.pos)
            : []
      expect(hex(encodeResponse(v.seq, code, v.status as never, body))).toBe(pad(v.hex))
    })
  }
  for (const v of vectors.event_reports) {
    it(v.name, () => {
      const host = decodeReport(bytes(v.hex))
      if (host.kind !== 'event') throw new Error('not an event')
      expect(hex(encodeEvent(v.event as never, payloadBytes(v.event, host.payload)))).toBe(pad(v.hex))
    })
  }
})
