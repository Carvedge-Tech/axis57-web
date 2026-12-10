import { useTranslation } from 'react-i18next'
import { useDeviceState } from '@/device/context'
import { cn } from '@/lib/utils'

/** Connection state of the dongle in the header. */
export function ConnectionPill() {
  const { t } = useTranslation()
  const { conn, demo } = useDeviceState()
  const label =
    conn === 'connected'
      ? demo
        ? t('connection.demo')
        : t('connection.connected')
      : conn === 'idle'
        ? t('connection.disconnected')
        : t(`connection.${conn}`)
  return (
    <div
      data-testid="connection-pill"
      data-state={conn}
      className="text-muted-foreground flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"
    >
      <span
        className={cn(
          'size-2 rounded-full',
          conn === 'connected' && (demo ? 'bg-warn' : 'bg-ok'),
          (conn === 'connecting' || conn === 'reconnecting') && 'bg-warn animate-pulse',
          conn === 'idle' && 'bg-muted-foreground/40',
        )}
      />
      {label}
    </div>
  )
}
