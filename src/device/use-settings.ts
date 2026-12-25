import { useCallback, useEffect, useRef, useState } from 'react'
import type { SettingValues } from '@/protocol/settings'
import { DeviceError } from './client'
import { useDeviceStore } from './context'

/**
 * The dongle's settings with optimistic updates: the page shows a change at
 * once and rolls back if the dongle refuses it.
 */
export function useSettings(onError: (e: unknown) => void) {
  const store = useDeviceStore()
  const [values, setValues] = useState<SettingValues | null>(null)
  const [loadError, setLoadError] = useState<DeviceError | null>(null)
  const latest = useRef<SettingValues | null>(null)
  useEffect(() => {
    latest.current = values
  }, [values])

  const load = useCallback(async () => {
    try {
      const r = await store.device.request('GET_SETTINGS', {})
      setLoadError(null)
      setValues(Object.fromEntries(r.settings.map((s) => [s.id, s.value])))
    } catch (e) {
      setLoadError(e instanceof DeviceError ? e : new DeviceError('GET_SETTINGS', 'TIMEOUT'))
    }
  }, [store])

  useEffect(() => {
    // after the effect: load() may fail synchronously (not connected)
    void Promise.resolve().then(load)
  }, [load])

  const set = useCallback(
    async (id: number, value: number) => {
      const prev = latest.current?.[id]
      if (prev === value) return
      setValues((v) => (v ? { ...v, [id]: value } : v))
      try {
        const r = await store.device.request('SET_SETTING', { id, value })
        setValues((v) => (v ? { ...v, [id]: r.value } : v))
        void store.refreshStatus()
      } catch (e) {
        setValues((v) => (v && prev !== undefined ? { ...v, [id]: prev } : v))
        onError(e)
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
