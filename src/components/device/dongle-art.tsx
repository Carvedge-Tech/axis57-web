import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'

// Nano USB receiver seen from the top, in mm: USB-A plug above, ribbed cap below.
const PLUG = { x: 1, y: 0, w: 12, h: 12 }
const CAP = { x: 0, y: PLUG.h, w: 14, h: 5.5 }
const W = CAP.w
const H = PLUG.h + CAP.h
const CX = W / 2
const HOLE = { w: 2.6, h: 2.4, y: 3.5, dx: 2.6 } // two square holes, centres at CX -/+ dx
const RIBS = [1, 2].map((i) => CAP.y + (CAP.h * i) / 3 - 0.25) // two ribs, 0.5 mm high

// Keyframes as constants: a new array on every render would restart them.
const GREET = { opacity: [0, 0.5, 0] }
const GREET_DELAY_S = 0.5

/**
 * The 2.4G dongle (nano receiver) from the top: no light, no logo.
 * @p active false: faded (offline). @p greet: one soft green light from the
 * plug down to the cap (the page just connected through this dongle).
 */
export function DongleArt({
  active = true,
  greet,
  className,
}: {
  active?: boolean
  greet?: boolean
  className?: string
}) {
  const still = useReducedMotion()
  return (
    <svg
      viewBox={`-0.3 -0.3 ${W + 0.6} ${H + 0.6}`}
      className={cn('transition-opacity', !active && 'opacity-50', className)}
      aria-hidden="true"
      data-testid="dongle-art"
      data-inactive={active ? undefined : ''}
    >
      <rect
        x={PLUG.x}
        y={PLUG.y}
        width={PLUG.w}
        height={PLUG.h + 1} // runs under the cap
        rx="0.8"
        className="fill-muted-foreground/25 stroke-border"
        strokeWidth="0.25"
      />
      {[-1, 1].map((s) => (
        <rect
          key={s}
          x={CX + s * HOLE.dx - HOLE.w / 2}
          y={HOLE.y}
          width={HOLE.w}
          height={HOLE.h}
          rx="0.3"
          className="fill-foreground/35"
        />
      ))}
      <rect x={CAP.x} y={CAP.y} width={CAP.w} height={CAP.h} rx="1.2" className="fill-foreground" />
      {RIBS.map((y) => (
        <rect key={y} x={CAP.x} y={y} width={CAP.w} height="0.5" className="fill-background/15" />
      ))}
      {greet && !still && (
        <g data-testid="dongle-greet">
          {[
            { x: PLUG.x, y: PLUG.y, w: PLUG.w, h: PLUG.h, rx: 0.8, delay: 0 },
            { x: CAP.x, y: CAP.y, w: CAP.w, h: CAP.h, rx: 1.2, delay: 0.25 },
          ].map((r) => (
            <motion.rect
              key={r.y}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              rx={r.rx}
              className="fill-ok pointer-events-none"
              initial={{ opacity: 0 }}
              animate={GREET}
              transition={{ duration: 0.9, delay: GREET_DELAY_S + r.delay, ease: 'easeInOut' }}
            />
          ))}
        </g>
      )}
    </svg>
  )
}
