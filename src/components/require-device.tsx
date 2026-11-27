import type { ReactNode } from 'react'
import { useDeviceState } from '@/device/context'
import { ConnectPage } from '@/pages/connect'

/** Render @p children only while a dongle (or the demo) is connected. */
export function RequireDevice({ children }: { children: ReactNode }) {
  const { conn } = useDeviceState()
  return conn === 'connected' ? <>{children}</> : <ConnectPage />
}
