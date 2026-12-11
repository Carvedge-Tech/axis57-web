/**
 * Key events on pages that show the keyboard live.
 */
import { useEffect, useState } from 'react'
import { useDeviceState, useDeviceStore, useKeyState } from '@/device/context'
import type { KeyState } from '@/device/store'
import { BindingType } from '@/protocol/constants'
import { KEY_BY_USAGE } from './hid'

const IDLE: KeyState = { down: new Set(), layers: 1 }

function useVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || !document.hidden)
  useEffect(() => {
    const on = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return visible
}

/**
 * The keys held on the keyboard while the page is mounted and the tab is in
 * front (key events off otherwise). Errors are ignored: older firmware without
 * key events just shows no keys.
 */
export function useLiveKeys(): KeyState {
  const store = useDeviceStore()
  const { conn } = useDeviceState()
  const keys = useKeyState()
  const visible = useVisible()
  const on = visible && conn === 'connected'

  useEffect(() => {
    if (!on) return
    const k = store.acquireKeyEvents()
    k.ready.catch(() => {})
    return k.release
  }, [on, store])

  useDemoKeys(on)
  return on ? keys : IDLE
}

/**
 * Demo: the computer's keyboard plays the AXIS-57 while @p on (keys found on
 * the base layer of the simulated keyboard).
 */
export function useDemoKeys(on: boolean) {
  const store = useDeviceStore()
  const { demo } = useDeviceState()

  useEffect(() => {
    const mock = store.mock
    if (!on || !demo || !mock) return
    const posOf = (code: string) => {
      const usage = [...KEY_BY_USAGE.values()].find((k) => k.code === code)?.usage
      return usage === undefined
        ? -1
        : mock.keymap[0].findIndex((b) => b.type === BindingType.KEY && b.p1 === 0 && b.p2 === usage)
    }
    const key = (down: boolean) => (e: KeyboardEvent) => {
      if (e.repeat || (e.target as HTMLElement)?.tagName === 'INPUT') return
      const p = posOf(e.code)
      if (p >= 0) mock.pressKey(p, down)
    }
    const d = key(true)
    const u = key(false)
    window.addEventListener('keydown', d)
    window.addEventListener('keyup', u)
    return () => {
      window.removeEventListener('keydown', d)
      window.removeEventListener('keyup', u)
    }
  }, [on, demo, store])
}
