import { motion } from 'framer-motion'
import { CAP, KEYS, halfOutline } from '@/data/layout'
import { cn } from '@/lib/utils'

/** Miniature of one half from the real switch positions. */
export function HalfArt({
  hand,
  active,
  flash,
  className,
}: {
  hand: 'L' | 'R'
  active: boolean
  flash?: number // change to replay the identify flash
  className?: string
}) {
  const ks = KEYS.filter((k) => k.hand === hand)
  const b = halfOutline(hand, 4) // both halves the same size
  const w = b.x1 - b.x0
  const h = b.y1 - b.y0
  return (
    <svg viewBox={`${b.x0} ${b.y0} ${w} ${h}`} className={cn('w-full', className)} aria-hidden="true">
      <rect
        x={b.x0}
        y={b.y0}
        width={w}
        height={h}
        rx="7"
        className={cn('transition-colors', active ? 'fill-muted' : 'fill-muted/50')}
      />
      {ks.map((k) => (
        <rect
          key={k.pos}
          x={k.x - CAP / 2 + 1}
          y={k.y - CAP / 2 + 1}
          width={CAP - 2}
          height={CAP - 2}
          rx="3"
          className={cn(
            'transition-colors',
            active ? (k.mod ? 'fill-foreground/20' : 'fill-background') : 'fill-background/50',
          )}
        />
      ))}
      {flash !== undefined && flash > 0 && (
        <motion.rect
          key={flash}
          x={b.x0}
          y={b.y0}
          width={w}
          height={h}
          rx="7"
          className="fill-fn"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.35, 0, 0.35, 0, 0.35, 0] }}
          transition={{ duration: 1.2 }}
        />
      )}
    </svg>
  )
}
