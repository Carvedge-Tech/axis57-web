/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import vectors from './__fixtures__/cfg_vectors.json'
import { ProtocolError, decodeReport, encodeRequest, type RequestArgs } from './codec'
import { REPORT_LEN, type CmdName } from './constants'

const bytes = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))
const padded = (h: string) => {
  const out = new Uint8Array(REPORT_LEN)
  out.set(bytes(h))
  return out
}
const toHex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')

type Flat = Record<string, unknown>

/** Vector payloads use the flat field names of the generator; the codec nests halves. */
function fromVector(cmdOrEvt: string, p: Flat | null): unknown {
  if (p === null) return null
  if (cmdOrEvt === 'GET_STATUS' || cmdOrEvt === 'EVT_STATUS') {
    const half = (s: string) => ({
      link: p[`${s}_link`],
      battery: p[`${s}_battery`],
      power: p[`${s}_power`],
      sync: p[`${s}_sync`],
      rssi: p[`${s}_rssi`],
    })
    return {
      flags: p.flags,
      mac: p.mac,
      cfg_crc: p.cfg_crc,
      half: [half('l'), half('r')],
      ble_mac: [p.ble_mac0, p.ble_mac1, p.ble_mac2],
      channel: p.channel ?? null,
      dongle: p.dongle ?? null,
      via: p.via ?? null,
      slot: p.slot ?? null,
      nslots: p.nslots ?? null,
    }
  }
  if (cmdOrEvt === 'GET_LOCKS') {
    return { layer: p.layer, exists: BigInt(`0x${p.exists}`), locked: BigInt(`0x${p.locked}`) }
  }
  return p
}

describe('requests', () => {
  for (const v of vectors.requests) {
    it(v.name, () => {
      const cmd = v.cmd as CmdName
      const out = encodeRequest(v.seq, cmd, v.args as RequestArgs[typeof cmd])
      expect(out.length).toBe(REPORT_LEN)
      const n = v.hex.length / 2
      expect(toHex(out.subarray(0, n))).toBe(v.hex)
      expect(out.subarray(n).every((b) => b === 0)).toBe(true)
    })
  }
})

describe('responses', () => {
  for (const v of vectors.responses) {
    it(v.name, () => {
      const d = decodeReport(padded(v.hex))
      expect(d.kind).toBe('response')
      if (d.kind !== 'response') return
      expect(d.seq).toBe(v.seq)
      expect(d.cmd).toBe(v.cmd)
      expect(d.status).toBe(v.status)
      if (v.status === 'OK') {
        expect(d.payload).toEqual(fromVector(v.cmd as string, v.payload as Flat))
        expect(d.error).toBeNull()
      } else {
        expect(d.payload).toBeNull()
        expect(d.error).toEqual(v.payload)
      }
    })
  }
})

describe('events', () => {
  for (const v of vectors.event_reports) {
    it(v.name, () => {
      const d = decodeReport(padded(v.hex))
      expect(d).toEqual({ kind: 'event', event: v.event, payload: fromVector(v.event, v.payload as Flat) })
    })
  }
})

describe('bad reports', () => {
  for (const v of vectors.bad_reports) {
    it(v.name, () => {
      expect(() => decodeReport(bytes(v.hex))).toThrow(ProtocolError)
    })
  }
})

describe('encodeRequest limits', () => {
  it('rejects 0 or more than 14 bindings', () => {
    const b = { type: 2, p1: 0, p2: 4 }
    expect(() => encodeRequest(1, 'KEYMAP_WRITE', { layer: 0, start: 0, bindings: [] })).toThrow()
    expect(() =>
      encodeRequest(1, 'KEYMAP_WRITE', { layer: 0, start: 0, bindings: Array(15).fill(b) }),
    ).toThrow()
  })
})

// The fixture is a copy; the firmware repo holds the original.
const fwCopy = path.resolve(import.meta.dirname, '../../../axis57-fw/docs/cfg_vectors.json')
describe.skipIf(!existsSync(fwCopy))('vector fixture', () => {
  it('matches the firmware repo (run scripts/sync-vectors.mjs)', () => {
    const here = readFileSync(path.resolve(import.meta.dirname, '__fixtures__/cfg_vectors.json'), 'utf8')
    expect(here).toBe(readFileSync(fwCopy, 'utf8'))
  })
})

describe('status from older firmware', () => {
  it('has no channel / dongle / via without the appended bytes', () => {
    // GET_STATUS response, 19-byte payload (ESB dongle firmware)
    const r = new Uint8Array(64)
    r.set([1, 9, 0x82, 0, 19, 0x01, 0, 0x78, 0x56, 0x34, 0x12, 2, 50, 0, 1, 0, 1, 255, 0, 0, 0, 0, 0, 0])
    const d = decodeReport(r)
    expect(d.kind).toBe('response')
    if (d.kind !== 'response' || d.status !== 'OK') throw new Error('not ok')
    const s = d.payload as { channel: number | null; via: number | null; cfg_crc: number }
    expect(s.cfg_crc).toBe(0x12345678)
    expect(s.channel).toBeNull()
    expect(s.via).toBeNull()
  })
  it('has no slot / nslots from firmware before the wireless slots (22 bytes)', () => {
    const r = new Uint8Array(64)
    r.set([
      1, 9, 0x82, 0, 22, 0x01, 0, 0x78, 0x56, 0x34, 0x12, 2, 50, 0, 1, 0, 1, 255, 0, 0, 0, 0, 0, 0, 3, 2, 0,
    ])
    const d = decodeReport(r)
    if (d.kind !== 'response' || d.status !== 'OK') throw new Error('not ok')
    const s = d.payload as { channel: number | null; slot: number | null; nslots: number | null }
    expect(s.channel).toBe(3)
    expect(s.slot).toBeNull()
    expect(s.nslots).toBeNull()
  })
})
