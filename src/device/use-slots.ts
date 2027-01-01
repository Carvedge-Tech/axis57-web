/**
 * The left half's wireless slots (GET_SLOTS / SET_SLOT_TYPE / SET_MAC).
 * Reloads when the status says the slots changed (selected slot, a link).
 */
import { useCallback, useEffect, useState } from 'react'
import type { Slots } from '@/protocol/codec'
import { HalfCap, Target } from '@/protocol/constants'
import { DeviceError } from './client'
import { useDeviceState, useDeviceStore } from './context'

export type SlotsState =
  | { kind: 'loading' }
  | { kind: 'unsupported' } // left half firmware without slots
  | { kind: 'error'; error: DeviceError }
  | { kind: 'ok'; slots: Slots }

export function useSlots() {
  const store = useDeviceStore()
  const { status, info } = useDeviceState()
  const [loaded, setState] = useState<SlotsState>({ kind: 'loading' })
  const left = info[Target.LEFT]
  const noCap = !!left && left.present === 1 && (left.caps & HalfCap.SLOTS) === 0

  const load = useCallback(async () => {
    try {
      const slots = await store.device.request('GET_SLOTS', {})
      setState({ kind: 'ok', slots })
    } catch (e) {
      const err = e instanceof DeviceError ? e : new DeviceError('GET_SLOTS', 'TIMEOUT')
      setState(err.status === 'UNKNOWN_CMD' ? { kind: 'unsupported' } : { kind: 'error', error: err })
    }
  }, [store])

  // what the status shows of the slots: reload when it changes
  const key = status
    ? `${status.slot}/${status.channel}/${status.mac}/${status.dongle}/${status.half[0].link}/${status.flags & 1}`
    : ''
  useEffect(() => {
    if (!noCap) void Promise.resolve().then(load)
  }, [load, key, noCap])
  const state: SlotsState = noCap ? { kind: 'unsupported' } : loaded

  const setType = useCallback(
    async (slot: number, type: number) => {
      await store.device.request('SET_SLOT_TYPE', { slot, type })
      await load()
      await store.refreshStatus()
    },
    [store, load],
  )

  const setMac = useCallback(
    async (slot: number, state: number) => {
      await store.device.request('SET_MAC', { target: slot + 1, state })
      await load()
      await store.refreshStatus()
    },
    [store, load],
  )

  return { state, reload: load, setType, setMac }
}
