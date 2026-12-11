import { motion, useReducedMotion } from 'framer-motion'
import { SWEEP_CAP_S, SWEEP_PAUSE_S, SWEEP_S, sweepDelay } from '@/lib/motion'
import { CAP, KEYS, KEY_BY_POS, MIC_POS, halfOutline } from '@/data/layout'

const TILT = 7 // degrees each half turns outwards, like on a desk
const PAD = 14 // mm around both halves, room for the tilt

// The layer keys carry only a coloured dot on the printed caps (keycaps/keymap.json).
const LAYER_DOTS: Record<string, string> = { 'L,4,2': 'fill-sys', 'R,4,2': 'fill-fn' }

/**
 * Microphone opening on the left half: the mirror image of the right half's
 * mic key (inner thumb), where the left half has no key. 10 x 1.5 mm.
 */
function micSlot() {
  const mic = KEY_BY_POS.get(MIC_POS)!
  const l = halfOutline('L', 4)
  const r = halfOutline('R', 4)
  const cx = l.x0 + (r.x1 - mic.x) // both outlines are the same size, mirrored
  return { x: cx - 5, y: mic.y - 0.75, width: 10, height: 1.5 }
}

/**
 * Both halves from the real switch positions, turned slightly outwards, with a
 * soft light sweeping across the caps while the page waits for a keyboard.
 */
export function KeyboardArt({ className }: { className?: string }) {
  const still = useReducedMotion()
  const outlines = (['L', 'R'] as const).map((hand) => ({ hand, b: halfOutline(hand, 4) }))
  const x0 = Math.min(...outlines.map((o) => o.b.x0)) - PAD
  const x1 = Math.max(...outlines.map((o) => o.b.x1)) + PAD
  const y0 = Math.min(...outlines.map((o) => o.b.y0)) - PAD
  const y1 = Math.max(...outlines.map((o) => o.b.y1)) + PAD
  const span = x1 - x0
  // Same timing for every cap, shifted by its x: the light crosses the board.
  const wave = (x: number) => ({
    duration: SWEEP_CAP_S,
    delay: 0.6 + sweepDelay(x, x0, span),
    repeat: Infinity,
    repeatDelay: SWEEP_S + SWEEP_PAUSE_S - SWEEP_CAP_S,
    ease: 'easeInOut' as const,
  })
  const mic = micSlot()

  return (
    <svg
      viewBox={`${x0} ${y0} ${span} ${y1 - y0}`}
      className={className}
      aria-hidden="true"
      data-testid="keyboard-art"
    >
      {outlines.map(({ hand, b }) => {
        const cx = (b.x0 + b.x1) / 2
        const cy = (b.y0 + b.y1) / 2
        const keys = KEYS.filter((k) => k.hand === hand)
        return (
          <g key={hand} transform={`rotate(${hand === 'L' ? -TILT : TILT} ${cx} ${cy})`}>
            <rect
              x={b.x0}
              y={b.y0}
              width={b.x1 - b.x0}
              height={b.y1 - b.y0}
              rx="8"
              className="fill-muted stroke-border"
              strokeWidth="0.6"
            />
            {hand === 'L' && (
              <motion.rect
                {...mic}
                rx="0.75"
                className="fill-foreground"
                data-testid="mic-slot"
                initial={{ opacity: 0.4 }}
                animate={still ? undefined : { opacity: [0.4, 0.85, 0.4] }}
                transition={wave(mic.x + mic.width / 2)}
              />
            )}
            {keys.map((k) => {
              const id = `${k.hand},${k.row},${k.col}`
              const x = k.x - CAP / 2 + 1
              const y = k.y - CAP / 2 + 1
              return (
                <g key={k.pos}>
                  <rect
                    x={x}
                    y={y}
                    width={CAP - 2}
                    height={CAP - 2}
                    rx="3"
                    className={k.mod ? 'fill-foreground/20' : 'fill-background'}
                  />
                  {LAYER_DOTS[id] && <circle cx={k.x} cy={k.y} r="1.8" className={LAYER_DOTS[id]} />}
                  {!still && (
                    <motion.rect
                      x={x}
                      y={y}
                      width={CAP - 2}
                      height={CAP - 2}
                      rx="3"
                      className="fill-foreground"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: [0, 0.14, 0] }}
                      transition={wave(k.x)}
                    />
                  )}
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}
