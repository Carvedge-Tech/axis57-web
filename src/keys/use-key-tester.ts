/**
 * Key tester: asks the dongle for EVT_KEY and tracks which keys are down,
 * which were pressed at least once, and the active layers.
 */
import { useCallback, useEffect, useState } from 'react'
import { useDeviceState, useDeviceStore } from '@/device/context'

export interface KeyTesterState {
  on: boolean
  down: ReadonlySet<number>
  seen: ReadonlySet<number>
  layers: number // bit mask, bit 0 = base
  presses: number
}

const OFF: KeyTesterState = { on: false, down: new Set(), seen: new Set(), layers: 1, presses: 0 }

export function useKeyTester(onError: (e: unknown) => void) {
  const store = useDeviceStore()
  const { conn } = useDeviceState()
  const [st, setSt] = useState<KeyTesterState>(OFF)

  useEffect(() => {
    if (!st.on) return
    const off = store.onEvent((e) => {
      if (e.event !== 'EVT_KEY') return
      const { pos, pressed, layers } = e.payload
      setSt((s) => {
        const down = new Set(s.down)
        const seen = new Set(s.seen)
        if (pressed) {
          down.add(pos)
          seen.add(pos)
        } else down.delete(pos)
        return { ...s, down, seen, layers, presses: s.presses + (pressed ? 1 : 0) }
      })
    })
    return () => {
      off()
    }
  }, [st.on, store])

  useEffect(() => {
    if (!st.on) return
    return () => {
      void store.device.request('KEY_EVENTS', { on: false }).catch(() => {})
    }
  }, [st.on, store])

  const setOn = useCallback(
    async (on: boolean) => {
      try {
        await store.device.request('KEY_EVENTS', { on })
        setSt(on ? { ...OFF, on: true } : OFF)
      } catch (e) {
        onError(e)
      }
    },
    [store, onError],
  )

  const resetSeen = useCallback(() => setSt((s) => ({ ...s, seen: new Set(), presses: 0 })), [])

  // the dongle forgets the tester after a reconnect
  const live = st.on && conn === 'connected'
  return { ...(live ? st : OFF), setOn, resetSeen }
}
