import { cn } from '@/lib/utils'

/** Two tilted halves: the axis57 split layout, reduced to a mark. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-7', className)} aria-hidden="true">
      <rect
        x="2.5"
        y="8"
        width="11.5"
        height="16"
        rx="3"
        transform="rotate(-8 8 16)"
        className="fill-foreground"
      />
      <rect
        x="18"
        y="8"
        width="11.5"
        height="16"
        rx="3"
        transform="rotate(8 24 16)"
        className="fill-foreground"
      />
      <circle cx="10.6" cy="20.2" r="1.6" className="fill-sys" />
      <circle cx="21.4" cy="20.2" r="1.6" className="fill-fn" />
    </svg>
  )
}
