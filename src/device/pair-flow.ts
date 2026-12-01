/**
 * Binding a new dongle to a dongle slot (docs/CONFIG_PROTOCOL.md "Binding a
 * dongle"): the page has the keyboard and the new dongle open at the same
 * time, gets the dongle's OOB data (DONGLE_PAIR) and hands it to the left
 * half (SLOT_BIND), then follows GET_SLOTS until the slot is bound.
 *
 * Pure flow with injected devices and clock (pair-flow.test.ts).
 */
import type { Slots } from '@/protocol/codec'
import { BindState, Cap, SlotFlag, Target } from '@/protocol/constants'
import type { DeviceClient } from './client'
import { DeviceError } from './client'

type Requester = Pick<DeviceClient, 'request'>

export interface PairDongle {
  client: Requester
  close(): Promise<void>
}

export interface PairDeps {
  keyboard: Requester
  /** Ask the user for the dongle (WebHID picker); null: cancelled. */
  openDongle(): Promise<PairDongle | null>
  sleep(ms: number): Promise<void>
  now(): number
}

export type PairStep = 'pick' | 'opening' | 'binding' | 'pairing'
export type PairFailure =
  | 'cancelled'
  | 'oldDongle' // dongle firmware without DONGLE_PAIR
  | 'oldKeyboard' // left half firmware without SLOT_BIND
  | 'notFound' // the keyboard did not find the dongle in time
  | 'failed' // pairing refused / failed
  | 'timeout' // no result from the keyboard
  | 'device' // a request failed (status in `status`)

export type PairResult = { ok: true; replaced: boolean } | { ok: false; reason: PairFailure; status?: string }

export const PAIR_WINDOW_S = 60
export const PAIR_TIMEOUT_MS = 40000
const POLL_MS = 500

const fail = (reason: PairFailure, status?: string): PairResult => ({ ok: false, reason, status })

export async function pairDongle(
  slot: number,
  deps: PairDeps,
  onStep: (s: PairStep) => void = () => {},
): Promise<PairResult> {
  onStep('pick')
  const dongle = await deps.openDongle()
  if (!dongle) return fail('cancelled')
  let replaced = false
  try {
    const info = await dongle.client.request('GET_INFO', { target: Target.DONGLE })
    if ((info.caps & Cap.PAIR) === 0) return fail('oldDongle')
    onStep('opening')
    const oob = await dongle.client.request('DONGLE_PAIR', { seconds: PAIR_WINDOW_S })
    replaced = oob.bound !== 0
    onStep('binding')
    const { addr_type, addr, r, c } = oob
    try {
      await deps.keyboard.request('SLOT_BIND', { slot, addr_type, addr, r, c })
    } catch (e) {
      if (e instanceof DeviceError && e.status === 'UNKNOWN_CMD') return fail('oldKeyboard')
      throw e
    }
  } catch (e) {
    return fail('device', e instanceof DeviceError ? e.status : String(e))
  } finally {
    await dongle.close().catch(() => {})
  }

  // the left half reconnects its dongle: the page may lose a relay through
  // the old dongle for a moment, so errors here only wait
  const end = deps.now() + PAIR_TIMEOUT_MS
  let pairing = false
  while (deps.now() < end) {
    await deps.sleep(POLL_MS)
    let s: Slots
    try {
      s = await deps.keyboard.request('GET_SLOTS', {}, { retries: 0 })
    } catch {
      continue
    }
    if (s.bind_slot !== slot) continue
    if (s.bind_state === BindState.PAIRING && !pairing) {
      pairing = true
      onStep('pairing')
    }
    if (s.bind_state === BindState.DONE && (s.slots[slot]?.flags ?? 0) & SlotFlag.BOUND)
      return { ok: true, replaced }
    if (s.bind_state === BindState.FAILED) return fail(pairing ? 'failed' : 'notFound')
  }
  return fail('timeout')
}
