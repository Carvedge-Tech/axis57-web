import { rssiBars } from '@/lib/format'
import { cn } from '@/lib/utils'

export function SignalBars({ rssi, className }: { rssi: number; className?: string }) {
  const n = rssiBars(rssi)
  return (
    <span
      className={cn('inline-flex h-3.5 items-end gap-[2px]', className)}
      title={rssi ? `${rssi} dBm` : undefined}
    >
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={cn(
            'w-[3px] rounded-full transition-colors',
            i <= n ? 'bg-foreground/80' : 'bg-muted-foreground/25',
          )}
          style={{ height: `${25 * i}%` }}
        />
      ))}
    </span>
  )
}
