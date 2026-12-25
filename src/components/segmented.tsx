import { motion } from 'framer-motion'
import { useId, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface SegmentOption<T extends string | number> {
  value: T
  disabled?: boolean
  label: ReactNode
}

/** Single-choice segmented control (radio group) with a sliding highlight. */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
  label,
  className,
  testId,
}: {
  value: T | null
  options: SegmentOption<T>[]
  onChange: (v: T) => void
  disabled?: boolean
  label: string
  className?: string
  testId?: string
}) {
  const id = useId()
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled}
      data-testid={testId}
      className={cn(
        'bg-muted inline-flex rounded-lg p-0.5 text-sm',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled || o.disabled}
            aria-disabled={disabled || o.disabled}
            data-value={o.value}
            onClick={() => !on && onChange(o.value)}
            className={cn(
              'focus-visible:ring-ring/50 relative disabled:opacity-40 rounded-md px-3 py-1 font-medium transition-colors outline-none focus-visible:ring-2',
              on ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {on && (
              <motion.span
                layoutId={`seg-${id}`}
                className="bg-background absolute inset-0 rounded-md shadow-sm ring-1 ring-black/5 dark:ring-white/10"
                transition={{ type: 'spring', stiffness: 500, damping: 38 }}
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        )
      })}
    </div>
  )
}
