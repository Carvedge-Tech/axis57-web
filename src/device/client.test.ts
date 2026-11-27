import { describe, expect, it, vi } from 'vitest'
import { Link, Target } from '@/protocol/constants'
import { DeviceClient, DeviceError } from './client'
import { MockDongle, MockTransport } from './mock'
import type { Transport } from './transport'

function setup(opts = {}) {
  const dongle = new MockDongle({ latency: 1, ...opts })
  const client = new DeviceClient(new MockTransport(dongle))
  return { dongle, client }
}

describe('DeviceClient + MockDongle', () => {
  it('reads info and status', async () => {
    const { client } = setup()
    const info = await client.request('GET_INFO', { target: Target.DONGLE })
    expect(info.version).toBe('v0.2.0')
    expect(info.present).toBe(1)
    const st = await client.request('GET_STATUS', {})
    expect(st.half[0].link).toBe(Link.UP)
    expect(st.half[0].battery).toBe(86)
  })

  it('reports device errors with their status', async () => {
    const { client } = setup({ rightOffline: true })
    await expect(client.request('IDENTIFY', { target: Target.RIGHT })).rejects.toMatchObject({
      status: 'OFFLINE',
    })
  })

  it('serialises concurrent requests and matches by seq', async () => {
    const { client } = setup()
    const [a, b, c] = await Promise.all([
      client.request('GET_INFO', { target: 0 }),
      client.request('GET_INFO', { target: 1 }),
      client.request('GET_INFO', { target: 2 }),
    ])
    expect([a.target, b.target, c.target]).toEqual([0, 1, 2])
  })

  it('half without AXP_INFO firmware is not present', async () => {
    const { client } = setup({ oldHalves: true })
    expect((await client.request('GET_INFO', { target: Target.LEFT })).present).toBe(0)
  })

  it('delivers status events when a half changes', async () => {
    const { client, dongle } = setup()
    const seen = vi.fn()
    client.onEvent(seen)
    dongle.setHalf(1, { link: Link.OFFLINE })
    await vi.waitFor(() => expect(seen).toHaveBeenCalled())
    const e = seen.mock.calls[0][0]
    expect(e.event).toBe('EVT_STATUS')
    expect(e.payload.half[1].link).toBe(Link.OFFLINE)
  })

  it('times out and retries once, ignoring late answers', async () => {
    vi.useFakeTimers()
    const sent: Uint8Array[] = []
    const t: Transport = {
      name: 'dead',
      send: async (r) => void sent.push(r),
      onReport: () => () => {},
      close: async () => {},
    }
    const client = new DeviceClient(t)
    const p = client.request('GET_STATUS', {}, { timeoutMs: 100 })
    const check = expect(p).rejects.toBeInstanceOf(DeviceError)
    await vi.advanceTimersByTimeAsync(250)
    await check
    expect(sent).toHaveLength(2)
    expect(sent[0][1]).not.toBe(sent[1][1]) // new seq for the retry
    vi.useRealTimers()
  })

  it('rejects pending requests on close', async () => {
    const t: Transport = { name: 'x', send: async () => {}, onReport: () => () => {}, close: async () => {} }
    const client = new DeviceClient(t)
    const p = client.request('GET_STATUS', {}, { timeoutMs: 10_000 })
    await client.close()
    await expect(p).rejects.toMatchObject({ status: 'CLOSED' })
  })
})
