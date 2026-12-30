import { motion, useReducedMotion } from 'framer-motion'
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

const MARGIN = 5
const HALVES = (['L', 'R'] as const).map((hand) => ({ hand, b: halfOutline(hand, 3.5) }))
const B = {
  x0: HALVES[0].b.x0 - MARGIN + 3.5,
  y0: HALVES[0].b.y0 - MARGIN + 3.5,
  x1: HALVES[1].b.x1 + MARGIN - 3.5,
  y1: HALVES[1].b.y1 + MARGIN - 3.5,
}
const W = B.x1 - B.x0
const H = B.y1 - B.y0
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
    <div className="-mx-1 overflow-x-auto px-1 pb-1" data-testid="keyboard">
      <div className="@container w-full min-w-[620px]">
        <div
          className="relative w-full select-none"
          style={{ aspectRatio: `${W} / ${H}`, fontSize: `calc(100cqw * 3.6 / ${W})` }}
        >
          {HALVES.map(({ hand, b }) => (
            <div
              key={hand}
              className="bg-muted/60 ring-foreground/5 absolute rounded-[1.6em] ring-1"
              style={{
                left: pct(b.x0 - B.x0, W),
                top: pct(b.y0 - B.y0, H),
                width: pct(b.x1 - b.x0, W),
                height: pct(b.y1 - b.y0, H),
              }}
            />
          ))}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full fill-foreground/40"
            viewBox={`${B.x0} ${B.y0} ${W} ${H}`}
          >
            <MicGrille />
          </svg>
          {KEYS.map((k) => {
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
                  left: pct(k.x - CAP / 2 + 0.6 - B.x0, W),
                  top: pct(k.y - CAP / 2 + 0.6 - B.y0, H),
                  width: pct(CAP - 1.2, W),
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
                    delay: sweepDelay(k.x, B.x0, W, LAYER_WAVE_S),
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
    </div>
  )
}
