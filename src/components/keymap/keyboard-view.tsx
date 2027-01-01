import { motion, useReducedMotion } from 'framer-motion'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { CAP, KEYS, halfOutline, type KeyGeom } from '@/data/layout'
import type { Binding } from '@/protocol/codec'
import { BindingType } from '@/protocol/constants'
import { capLabel } from '@/keys/labels'
import { isEditable, LAYER } from '@/keys/rules'
import { sweepDelay } from '@/lib/motion'
import { cn } from '@/lib/utils'
import { MicGrille } from '../device/mic-grille'
import { CapContent, LockBadge } from './keycap'

// Both halves use the same scale. Narrow editors stack them instead of clipping the right half.
const HALVES = (['L', 'R'] as const).map((hand) => ({
  hand,
  bounds: halfOutline(hand, 5),
  keys: KEYS.filter((k) => k.hand === hand),
}))
const left = HALVES[0].bounds
const W = HALVES[1].bounds.x1 - left.x0
const HALF_W = left.x1 - left.x0
const H = left.y1 - left.y0
const INSET = 1.5
const pct = (v: number, total: number) => `${(v / total) * 100}%`
/** Layer change: the legends fade in from left to right within this time (s). */
const LAYER_WAVE_S = 0.12
const LAYER_FADE_S = 0.1

/** Lower layers a transparent key falls through to (ADJ: SYS, then BASE). */
function inheritedBinding(map: Binding[][], layer: number, pos: number): Binding | null {
  const order = layer === LAYER.ADJ ? [LAYER.SYS, LAYER.BASE] : [LAYER.BASE]
  for (const l of order) if (map[l][pos].type !== BindingType.TRANS) return map[l][pos]
  return null
}

export function KeyboardView({
  map,
  slotTypes,
  layer,
  selected,
  onSelect,
  changed,
  pressed,
  tested,
  rejected,
}: {
  map: Binding[][]
  slotTypes?: number[]
  layer: number
  selected?: number | null
  onSelect?: (pos: number) => void
  changed?: ReadonlySet<number>
  pressed?: ReadonlySet<number>
  /** Key tester: keys pressed at least once. */
  tested?: ReadonlySet<number>
  rejected?: number | null
}) {
  const { t } = useTranslation()
  const still = useReducedMotion()
  const label = (k: KeyGeom) =>
    t('keymap.keyName', {
      half: t(k.hand === 'L' ? 'keymap.left' : 'keymap.right'),
      row: k.row + 1,
      col: k.col + 1,
    })

  return (
    <div className="@container pb-1" data-testid="keyboard">
      <div className="flex flex-col items-center justify-between gap-y-4 select-none @min-[620px]:flex-row">
        {HALVES.map(({ hand, bounds, keys }) => (
          <div
            key={hand}
            className="@container relative w-full max-w-[460px] @min-[620px]:w-[var(--half-width)] @min-[620px]:max-w-none"
            style={{ '--half-width': pct(HALF_W, W), aspectRatio: HALF_W / H } as CSSProperties}
          >
            <div className="absolute inset-0" style={{ fontSize: `calc(100cqw * 3.6 / ${HALF_W})` }}>
              <div
                className="bg-muted/60 ring-foreground/5 absolute rounded-[1.6em] ring-1"
                style={{ inset: `${pct(INSET, H)} ${pct(INSET, HALF_W)}` }}
              />
              {hand === 'L' && (
                <svg
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full fill-foreground/40"
                  viewBox={`${bounds.x0} ${bounds.y0} ${HALF_W} ${H}`}
                >
                  <MicGrille />
                </svg>
              )}
              {keys.map((k) => {
                const b = map[layer][k.pos]
                const l = capLabel(b, slotTypes)
                const inh = b.type === BindingType.TRANS ? inheritedBinding(map, layer, k.pos) : null
                const locked = !isEditable(layer, k.pos)
                const sel = selected === k.pos
                const down = pressed?.has(k.pos)
                return (
                  <button
                    key={k.pos}
                    type="button"
                    data-pos={k.pos}
                    data-testid={`key-${k.pos}`}
                    data-down={down ? '' : undefined}
                    aria-label={label(k)}
                    title={l.kind === 'key' || l.kind === 'consumer' ? l.name : undefined}
                    aria-pressed={sel}
                    disabled={!onSelect}
                    onClick={() => onSelect?.(k.pos)}
                    className={cn(
                      'absolute flex items-center justify-center overflow-hidden rounded-[0.55em] border text-center transition-[background-color,box-shadow,transform] duration-150 outline-none',
                      'focus-visible:ring-ring/60 focus-visible:ring-[0.18em]',
                      k.mod ? 'bg-secondary' : 'bg-card',
                      'border-foreground/10 shadow-[0_0.12em_0_0] shadow-foreground/10 hover:border-foreground/25',
                      locked && 'text-foreground/80',
                      sel && 'border-foreground ring-foreground/15 z-10 ring-[0.2em]',
                      rejected === k.pos && 'border-destructive ring-destructive/25 ring-[0.2em]',
                      down && 'bg-ok/25 border-ok translate-y-[0.08em] shadow-none',
                    )}
                    style={{
                      left: pct(k.x - CAP / 2 + 0.6 - bounds.x0, HALF_W),
                      top: pct(k.y - CAP / 2 + 0.6 - bounds.y0, H),
                      width: pct(CAP - 1.2, HALF_W),
                      height: pct(CAP - 1.2, H),
                    }}
                  >
                    {/* keyed by layer: a new layer replaces the legend and fades it in */}
                    <motion.span
                      key={layer}
                      className="flex items-center justify-center"
                      data-testid={`legend-${k.pos}`}
                      initial={still ? false : { opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{
                        duration: LAYER_FADE_S,
                        delay: sweepDelay(k.x, left.x0, W, LAYER_WAVE_S),
                      }}
                    >
                      <CapContent
                        base={layer === LAYER.BASE}
                        label={l}
                        inherited={inh ? capLabel(inh, slotTypes) : null}
                      />
                    </motion.span>
                    {locked && <LockBadge />}
                    {tested?.has(k.pos) && !down && (
                      <span
                        className="bg-ok/70 absolute inset-x-[22%] bottom-[9%] h-[0.12em] rounded-full"
                        data-testid={`tested-${k.pos}`}
                      />
                    )}
                    {changed?.has(k.pos) && (
                      <span
                        className="bg-warn absolute top-[7%] left-[8%] size-[0.38em] rounded-full"
                        data-testid={`changed-${k.pos}`}
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
