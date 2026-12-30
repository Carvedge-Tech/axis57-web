import type { DeviceStore } from '@/device/store'
import { draftKey } from './drafts'

// A recovery record belongs to one tab and one left controller. Never replay it automatically.
export interface Recovery {
  original: string
  target: string
}

const records = new WeakMap<DeviceStore, Map<string, Recovery | null>>()

export function recoveryFor(store: DeviceStore) {
  const owner = draftKey(store.getSnapshot())
  if (!owner) return null
  const key = 'axis57:restore:v1:' + owner
  const memory = records.get(store) ?? new Map<string, Recovery | null>()
  if (!records.has(store)) records.set(store, memory)
  const persistent = !store.getSnapshot().demo
  if (!memory.has(key) && persistent) {
    memory.set(key, null)
    try {
      const value = JSON.parse(sessionStorage.getItem(key) ?? 'null')
      if (typeof value?.original === 'string' && typeof value?.target === 'string') memory.set(key, value)
    } catch {
      // Storage is optional. The original is also downloaded before writing.
    }
  }
  function save(value: Recovery | null) {
    memory.set(key, value)
    if (!persistent) return
    try {
      if (value) sessionStorage.setItem(key, JSON.stringify(value))
      else sessionStorage.removeItem(key)
    } catch {
      // The in-memory record still survives reconnects in this page.
    }
  }
  return { owner, pending: memory.get(key) ?? null, save }
}
