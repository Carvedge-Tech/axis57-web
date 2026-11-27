import { createContext, useContext, useSyncExternalStore } from 'react'
import { deviceStore, type DeviceState, type DeviceStore } from './store'

/** The store in use; tests provide their own. */
export const DeviceStoreContext = createContext<DeviceStore>(deviceStore)

export function useDeviceStore(): DeviceStore {
  return useContext(DeviceStoreContext)
}

export function useDeviceState(): DeviceState {
  const s = useDeviceStore()
  return useSyncExternalStore(s.subscribe, s.getSnapshot)
}
