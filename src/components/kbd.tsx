import { cn } from '@/lib/utils'

/** Key cap chips for a key combination. */
export function KeyCombo({ parts, className }: { parts: string[]; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      {parts.map((p, i) => (
        <kbd
          key={`${p}-${i}`}
          className="bg-background text-foreground border-border min-w-7 rounded-md border border-b-2 px-1.5 py-0.5 text-center font-mono text-xs font-medium shadow-[0_1px_0_0] shadow-black/5"
        >
          {p}
        </kbd>
      ))}
    </span>
  )
}
