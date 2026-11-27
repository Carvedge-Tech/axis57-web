import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

export type LinkState = 'disconnected' | 'connecting' | 'connected'

/** Connection state of the dongle (wired to the device store in Task 2). */
export function ConnectionPill({ state = 'disconnected' }: { state?: LinkState }) {
  const { t } = useTranslation()
  return (
    <div
      data-testid="connection-pill"
      className="text-muted-foreground flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium"
    >
      <span
        className={cn(
          'size-2 rounded-full',
          state === 'connected' && 'bg-ok',
          state === 'connecting' && 'bg-warn animate-pulse',
          state === 'disconnected' && 'bg-muted-foreground/40',
        )}
      />
      {t(`connection.${state}`)}
    </div>
  )
}
