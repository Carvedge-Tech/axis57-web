/**
 * Key tester: keeps key events on (shared with the overview, see
 * DeviceStore.acquireKeyEvents) and tracks which keys were pressed at least
 * once and how many presses there were.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useDeviceState, useDeviceStore, useKeyState } from '@/device/context'

export interface KeyTesterState {
  on: boolean
  down: ReadonlySet<number>
  seen: ReadonlySet<number>
  layers: number // bit mask, bit 0 = base
  presses: number
}

const NONE: ReadonlySet<number> = new Set()

export function useKeyTester(onError: (e: unknown) => void) {
  const store = useDeviceStore()
  const { conn } = useDeviceState()
  const keys = useKeyState()
  const [on, setOnState] = useState(false)
  const [seen, setSeen] = useState<ReadonlySet<number>>(NONE)
  const [presses, setPresses] = useState(0)
  const release = useRef<(() => void) | null>(null)

  // count presses from the events (the key state only says what is down now)
  useEffect(() => {
    if (!on) return
    const off = store.onEvent((e) => {
      if (e.event !== 'EVT_KEY' || !e.payload.pressed) return
      const { pos } = e.payload
      setSeen((s) => (s.has(pos) ? s : new Set(s).add(pos)))
      setPresses((n) => n + 1)
    })
    return () => {
      off()
    }
  }, [on, store])

  // leaving the page releases the key events
  useEffect(
    () => () => {
      release.current?.()
      release.current = null
    },
    [],
  )

  const setOn = useCallback(
    async (next: boolean) => {
      release.current?.()
      release.current = null
      setSeen(NONE)
      setPresses(0)
      if (!next) {
        setOnState(false)
        return
      }
      const k = store.acquireKeyEvents()
      release.current = k.release
      try {
        await k.ready
        setOnState(true)
      } catch (e) {
        k.release()
        if (release.current === k.release) release.current = null
        onError(e)
      }
    },
    [store, onError],
  )

  const resetSeen = useCallback(() => {
    setSeen(NONE)
    setPresses(0)
  }, [])

  const live = on && conn === 'connected'
  const st: KeyTesterState = live
    ? { on: true, down: keys.down, seen, layers: keys.layers, presses }
    : { on: false, down: NONE, seen: NONE, layers: 1, presses: 0 }
  return { ...st, setOn, resetSeen }
}
