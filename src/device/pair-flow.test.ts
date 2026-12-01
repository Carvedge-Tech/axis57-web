import { describe, expect, it } from 'vitest'
import { DeviceClient } from './client'
import { MockDongle, MockPairDongle, MockTransport } from './mock'
import { pairDongle, type PairDeps, type PairStep } from './pair-flow'
import { BindState, SlotFlag } from '@/protocol/constants'

function setup(opts: { noSlots?: boolean; oldDongle?: boolean; away?: boolean } = {}) {
  const kb = new MockDongle({ latency: 0, noSlots: opts.noSlots })
  kb.bindStepMs = 5
  const nd = new MockPairDongle(2, 0)
  if (opts.oldDongle) nd.info.caps = 0
  if (!opts.away) kb.nearby.push(nd)
  const keyboard = new DeviceClient(new MockTransport(kb))
  let closed = 0
  const steps: PairStep[] = []
  const deps: PairDeps = {
    keyboard,
    openDongle: async () => ({
      client: new DeviceClient(new MockTransport(nd)),
      close: async () => {
        closed++
      },
    }),
    sleep: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 5))),
    now: () => Date.now(),
  }
  return { kb, nd, deps, steps, closed: () => closed, onStep: (s: PairStep) => steps.push(s) }
}

describe('pairing a dongle into a slot', () => {
  it('binds the new dongle to the slot', async () => {
    const t = setup()
    const r = await pairDongle(3, t.deps, t.onStep)
    expect(r).toEqual({ ok: true, replaced: false })
    expect(t.steps).toEqual(['pick', 'opening', 'binding', 'pairing'])
    expect(t.kb.slots[3].flags & SlotFlag.BOUND).toBe(SlotFlag.BOUND)
    expect(t.nd.boundTo).not.toBeNull()
    expect(t.closed()).toBe(1)
    const bind = t.kb.log.find((l) => l.cmd === 'SLOT_BIND')!.args
    expect(bind).toMatchObject({ slot: 3, addr: t.nd.addr, addr_type: 1 })
  })

  it('says when the dongle had another keyboard', async () => {
    const t = setup()
    t.nd.bindTo('other')
    expect(await pairDongle(3, t.deps)).toEqual({ ok: true, replaced: true })
  })

  it('cancelled picker', async () => {
    const t = setup()
    t.deps.openDongle = async () => null
    expect(await pairDongle(3, t.deps)).toEqual({ ok: false, reason: 'cancelled' })
  })

  it('old dongle / keyboard firmware', async () => {
    let t = setup({ oldDongle: true })
    expect(await pairDongle(3, t.deps)).toMatchObject({ ok: false, reason: 'oldDongle' })
    expect(t.closed()).toBe(1)
    t = setup({ noSlots: true })
    expect(await pairDongle(3, t.deps)).toMatchObject({ ok: false, reason: 'oldKeyboard' })
  })

  it('the keyboard does not find the dongle', async () => {
    const t = setup({ away: true })
    expect(await pairDongle(3, t.deps)).toMatchObject({ ok: false, reason: 'notFound' })
    expect(t.kb.bindState).toBe(BindState.FAILED)
  })

  it('not a dongle slot', async () => {
    const t = setup()
    expect(await pairDongle(0, t.deps)).toMatchObject({ ok: false, reason: 'device', status: 'BAD_ARG' })
  })

  it('times out without an answer', async () => {
    const t = setup()
    let clock = 0
    t.deps.now = () => clock
    t.deps.sleep = async () => {
      clock += 1000
    }
    t.deps.keyboard = {
      request: (async (cmd: string, a: unknown) => {
        if (cmd === 'GET_SLOTS') throw new Error('away')
        return new DeviceClient(new MockTransport(t.kb)).request(cmd as never, a as never)
      }) as DeviceClient['request'],
    }
    expect(await pairDongle(3, t.deps)).toMatchObject({ ok: false, reason: 'timeout' })
  })
})
