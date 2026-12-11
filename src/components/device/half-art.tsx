import { motion, useReducedMotion } from 'framer-motion'
import { CAP, KEYS, KEY_BY_POS, MIC_POS, halfOutline } from '@/data/layout'
import { SWEEP_CAP_S, SWEEP_PAUSE_S, SWEEP_S, sweepDelay } from '@/lib/motion'
import { cn } from '@/lib/utils'

const MARGIN = 4 // mm of case around the caps

// Keyframes as constants: a new array on every render would restart them.
const IDLE_CAP = { opacity: [0, 0.14, 0] }
const IDLE_MIC = { opacity: [0.4, 0.85, 0.4] }
const FLASH_CAP = { opacity: [0, 0.75, 0] }
const FLASH_MIC = { opacity: [0, 1, 0] }
const GREET_CAP = { opacity: [0, 0.22, 0] }
/** The greeting starts once the half has landed in its card. */
const GREET_DELAY_S = 0.5

// The layer keys carry only a coloured dot on the printed caps (keycaps/keymap.json).
const LAYER_DOTS: Record<string, string> = { 'L,4,2': 'fill-sys', 'R,4,2': 'fill-fn' }

/**
 * Microphone opening on the left half: the mirror image of the right half's
 * mic key (inner thumb), where the left half has no key. 10 x 1.5 mm.
 */
function micSlot() {
  const mic = KEY_BY_POS.get(MIC_POS)!
  const l = halfOutline('L', MARGIN)
  const r = halfOutline('R', MARGIN)
  const cx = l.x0 + (r.x1 - mic.x) // both outlines are the same size, mirrored
  return { x: cx - 5, y: mic.y - 0.75, width: 10, height: 1.5 }
}

/** x range (mm) the light crosses; default: the half itself. */
export interface SweepRange {
  x0: number
  span: number
}

/**
 * Miniature of one half from the real switch positions: case, caps, layer
 * key dots and (left) the microphone opening.
 * - @p sweep: a soft light crosses the caps over and over ('idle'; 'fast'
 *   while connecting), timed over @p range so two halves form one wave.
 * - @p flash: change it to send one green light across the half (identify).
 * - @p down: positions held on the keyboard, lit green.
 * - @p greet: one soft light across the half after it lands (just connected).
 */
export function HalfArt({
  hand,
  active = true,
  sweep,
  range,
  flash,
  down,
  greet,
  className,
}: {
  hand: 'L' | 'R'
  active?: boolean
  sweep?: 'idle' | 'fast'
  range?: SweepRange
  flash?: number
  down?: ReadonlySet<number>
  greet?: boolean
  className?: string
}) {
  const still = useReducedMotion()
  const ks = KEYS.filter((k) => k.hand === hand)
  const b = halfOutline(hand, MARGIN) // both halves the same size
  const w = b.x1 - b.x0
  const h = b.y1 - b.y0
  const r = range ?? { x0: b.x0, span: w }
  const mic = hand === 'L' ? micSlot() : null

  const total = sweep === 'fast' ? SWEEP_S / 2 : SWEEP_S
  const cap = sweep === 'fast' ? SWEEP_CAP_S / 2 : SWEEP_CAP_S
  const pause = sweep === 'fast' ? 0.2 : SWEEP_PAUSE_S
  const loop = (x: number) => ({
    duration: cap,
    delay: sweepDelay(x, r.x0, r.span, total),
    repeat: Infinity,
    repeatDelay: total + pause - cap,
    ease: 'easeInOut' as const,
  })
  // identify: one pass across this half; without motion all caps at once
  const once = (x: number) => ({
    duration: SWEEP_CAP_S,
    delay: still ? 0 : sweepDelay(x, b.x0, w),
    ease: 'easeInOut' as const,
  })
  const capRect = (k: { x: number; y: number }) => ({
    x: k.x - CAP / 2 + 1,
    y: k.y - CAP / 2 + 1,
    width: CAP - 2,
    height: CAP - 2,
    rx: 3,
  })
  const looping = !!sweep && !still

  return (
    <svg
      viewBox={`${b.x0} ${b.y0} ${w} ${h}`}
      className={cn('w-full overflow-visible', className)}
      aria-hidden="true"
      data-testid={`half-art-${hand}`}
    >
      <rect
        x={b.x0}
        y={b.y0}
        width={w}
        height={h}
        rx="7"
        className={cn('stroke-border transition-colors', active ? 'fill-muted' : 'fill-muted/50')}
        strokeWidth="0.6"
      />
      {mic && (
        <motion.rect
          // remount on a speed change so the loop restarts with the new timing
          key={`mic-${sweep ?? 'none'}`}
          {...mic}
          rx="0.75"
          className="fill-foreground"
          data-testid="mic-slot"
          initial={{ opacity: active ? 0.4 : 0.2 }}
          animate={looping ? IDLE_MIC : { opacity: active ? 0.4 : 0.2 }}
          transition={looping ? loop(mic.x + mic.width / 2) : { duration: 0.2 }}
        />
      )}
      {ks.map((k) => {
        const id = `${k.hand},${k.row},${k.col}`
        const held = down?.has(k.pos)
        return (
          <g key={k.pos}>
            <rect
              {...capRect(k)}
              data-pos={k.pos}
              data-down={held ? '' : undefined}
              className={cn(
                held ? 'fill-ok duration-75' : 'duration-300',
                'transition-colors',
                !held && (active ? (k.mod ? 'fill-foreground/20' : 'fill-background') : 'fill-background/50'),
              )}
            />
            {LAYER_DOTS[id] && (
              <circle cx={k.x} cy={k.y} r="1.8" className={cn(LAYER_DOTS[id], !active && 'opacity-40')} />
            )}
            {looping && (
              <motion.rect
                key={`loop-${sweep}`}
                {...capRect(k)}
                className="fill-foreground"
                initial={{ opacity: 0 }}
                animate={IDLE_CAP}
                transition={loop(k.x)}
              />
            )}
          </g>
        )
      })}
      {greet && !still && (
        <g data-testid="half-greet">
          {ks.map((k) => (
            <motion.rect
              key={k.pos}
              {...capRect(k)}
              className="fill-foreground pointer-events-none"
              initial={{ opacity: 0 }}
              animate={GREET_CAP}
              transition={{ ...once(k.x), delay: GREET_DELAY_S + sweepDelay(k.x, b.x0, w) }}
            />
          ))}
        </g>
      )}
      {flash !== undefined && flash > 0 && (
        <g key={flash} data-testid="half-sweep">
          {ks.map((k) => (
            <motion.rect
              key={k.pos}
              {...capRect(k)}
              className="fill-ok"
              initial={{ opacity: 0 }}
              animate={FLASH_CAP}
              transition={once(k.x)}
            />
          ))}
          {mic && (
            <motion.rect
              {...mic}
              rx="0.75"
              className="fill-ok"
              initial={{ opacity: 0 }}
              animate={FLASH_MIC}
              transition={once(mic.x + mic.width / 2)}
            />
          )}
        </g>
      )}
    </svg>
  )
}
