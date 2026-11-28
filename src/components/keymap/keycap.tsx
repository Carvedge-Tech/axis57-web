import { Lock, Mic } from 'lucide-react'
import type { CapLabel } from '@/keys/labels'
import { cn } from '@/lib/utils'

/** The legend of a key cap, sized in container units by the keyboard. */
export function CapContent({ label, inherited }: { label: CapLabel; inherited?: CapLabel | null }) {
  switch (label.kind) {
    case 'key': {
      const key = label.parts[label.parts.length - 1]
      const mods = label.parts.slice(0, -1)
      return (
        <span className="flex flex-col items-center leading-none">
          {mods.length > 0 && (
            <span className="text-muted-foreground mb-[0.25em] text-[0.62em] font-medium">
              {mods.join('+')}
            </span>
          )}
          <span
            className={cn(
              'font-medium',
              key.length > 4 ? 'text-[0.8em]' : key.length > 2 ? 'text-[0.9em]' : 'text-[1.15em]',
            )}
          >
            {key}
          </span>
        </span>
      )
    }
    case 'consumer':
      return <span className="text-[0.95em] font-medium">{label.text}</span>
    case 'layer':
      return (
        <span className="flex items-center gap-[0.3em] text-[1em] font-semibold">
          <span className={cn('size-[0.5em] rounded-full', label.layer === 1 ? 'bg-fn' : 'bg-sys')} />#
          {label.layer}
        </span>
      )
    case 'mic':
      return <Mic className="size-[1.3em]" strokeWidth={2.2} />
    case 'action':
      return <span className="text-sys text-[0.85em] font-semibold">{label.text}</span>
    case 'trans':
      return inherited ? (
        <span className="opacity-35">
          <CapContent label={inherited} />
        </span>
      ) : (
        <span className="text-muted-foreground/50 text-[0.9em]">▽</span>
      )
    default:
      return <span className="text-muted-foreground/40 text-[0.9em]">—</span>
  }
}

export function LockBadge() {
  return (
    <span className="text-muted-foreground/70 absolute top-[6%] right-[7%]">
      <Lock className="size-[0.7em]" strokeWidth={2.4} />
    </span>
  )
}
