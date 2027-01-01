import { useCallback, useEffect, useRef, useState } from 'react'
import type { SettingValues } from '@/protocol/settings'
import { DeviceError } from './client'
import { Link } from '@/protocol/constants'
import { useDeviceState, useDeviceStore } from './context'

/**
 * The dongle's settings with optimistic updates: the page shows a change at
 * once and rolls back if the dongle refuses it.
 */
export function useSettings(onError: (e: unknown) => void) {
  const store = useDeviceStore()
  const [values, setValues] = useState<SettingValues | null>(null)
  const [loadError, setLoadError] = useState<DeviceError | null>(null)
  const { status } = useDeviceState()
  const available = status?.via === null || status?.half[0].link === Link.UP
  // DeviceClient serializes replies. Keep the last acknowledged value separate
  // from the user's latest edit, so a rejected write never restores a failed edit.
  const confirmed = useRef<SettingValues>({})
  const pending = useRef(new Map<number, { value: number }>())
  const generation = useRef(0)

  const load = useCallback(async () => {
    const gen = ++generation.current
    pending.current.clear()
    setValues(null)
    try {
      if (!available) throw new DeviceError('GET_SETTINGS', 'OFFLINE')
      const r = await store.device.request('GET_SETTINGS', {})
      if (generation.current !== gen) return
      setLoadError(null)
      confirmed.current = Object.fromEntries(r.settings.map((s) => [s.id, s.value]))
      setValues({ ...confirmed.current })
    } catch (e) {
      if (generation.current === gen)
        setLoadError(e instanceof DeviceError ? e : new DeviceError('GET_SETTINGS', 'TIMEOUT'))
    }
  }, [store, available])

  useEffect(() => {
    // after the effect: load() may fail synchronously (not connected)
    void Promise.resolve().then(load)
  }, [load])

  const set = useCallback(
    async (id: number, value: number) => {
      if ((pending.current.get(id)?.value ?? confirmed.current[id]) === value) return
      const edit = { value }
      const gen = generation.current
      pending.current.set(id, edit)
      setValues((v) => (v ? { ...v, [id]: value } : v))
      try {
        const r = await store.device.request('SET_SETTING', { id, value })
        if (generation.current !== gen) return
        confirmed.current[id] = r.value
        void store.refreshStatus()
      } catch (e) {
        if (generation.current === gen) onError(e)
      } finally {
        if (pending.current.get(id) === edit) {
          pending.current.delete(id)
          const accepted = confirmed.current[id]
          setValues((v) => (v ? { ...v, [id]: accepted } : v))
        }
      }
    },
    [store, onError],
  )

  const reset = useCallback(async () => {
    try {
      const client = store.device
      await client.request('RESET_SETTINGS', {})
      await store.confirmSave(client)
      return true
    } catch (e) {
      onError(e)
      return false
    } finally {
      await load()
    }
  }, [store, load, onError])

  return { values, loadError, set, reset, reload: load }
}
