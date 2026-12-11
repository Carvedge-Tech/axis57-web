import { Zap } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { batteryTone } from '@/lib/format'
import { cn } from '@/lib/utils'
import { EASE } from '@/lib/motion'

/** Circular battery gauge; @p pct null = unknown. */
export function BatteryRing({
  pct,
  charging,
  size = 112,
  label,
}: {
  pct: number | null
  charging?: boolean
  size?: number
  label?: string
}) {
  const r = 44
  const c = 2 * Math.PI * r
  // MotionConfig reducedMotion only drops transforms: stop the ring and the loop here
  const still = useReducedMotion()
  const frac = pct === null ? 0 : Math.max(0, Math.min(100, pct)) / 100
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} className="stroke-muted fill-none" strokeWidth="7" />
        <motion.circle
          cx="50"
          cy="50"
          r={r}
          className={cn('fill-none stroke-current', batteryTone(pct))}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: still ? c * (1 - frac) : c }}
          animate={{ strokeDashoffset: c * (1 - frac) }}
          transition={still ? { duration: 0 } : { duration: 0.9, ease: EASE }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-heading text-2xl font-semibold tabular-nums tracking-tight">
          {pct === null ? '–' : pct}
          {pct !== null && <span className="text-muted-foreground ml-0.5 text-sm font-medium">%</span>}
        </span>
        {charging && (
          <motion.span
            className="text-warn"
            animate={still ? undefined : { opacity: [0.45, 1, 0.45] }}
            transition={{ duration: 2.4, repeat: Infinity }}
          >
            <Zap className="size-3.5 fill-current" />
          </motion.span>
        )}
      </div>
    </div>
  )
}
