import { useLayoutEffect, useRef } from 'react'
import { halfOutline } from '@/data/layout'
import { cn } from '@/lib/utils'
import { rememberHalf } from './fly'
import { HalfArt } from './half-art'

const TILT = 7 // degrees each half turns outwards, like on a desk
const PAD = 14 // mm around both halves, room for the tilt

const HALVES = (['L', 'R'] as const).map((hand) => ({ hand, b: halfOutline(hand, 4) }))
const X0 = Math.min(...HALVES.map((o) => o.b.x0)) - PAD
const X1 = Math.max(...HALVES.map((o) => o.b.x1)) + PAD
const Y0 = Math.min(...HALVES.map((o) => o.b.y0)) - PAD
const Y1 = Math.max(...HALVES.map((o) => o.b.y1)) + PAD
const W = X1 - X0
const H = Y1 - Y0
const pct = (v: number, total: number) => `${(v / total) * 100}%`

/**
 * Both halves from the real switch positions, turned slightly outwards, with a
 * soft light sweeping across the caps while the page waits for a keyboard
 * (faster while connecting). Where each half is drawn is remembered, so it
 * can fly into its overview card on connecting (./fly).
 */
export function KeyboardArt({ connecting, className }: { connecting?: boolean; className?: string }) {
  const refs = useRef<Partial<Record<'L' | 'R', HTMLDivElement | null>>>({})
  // measured on every render (connecting re-renders) and on resizes
  useLayoutEffect(() => {
    const measure = () =>
      HALVES.forEach(({ hand }) => {
        const el = refs.current[hand]
        if (el) rememberHalf(hand, el, hand === 'L' ? -TILT : TILT)
      })
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  })
  return (
    <div
      className={cn('relative', className)}
      style={{ aspectRatio: `${W} / ${H}` }}
      aria-hidden="true"
      data-testid="keyboard-art"
    >
      {HALVES.map(({ hand, b }) => (
        <div
          key={hand}
          ref={(el) => {
            refs.current[hand] = el
          }}
          className="absolute"
          style={{
            left: pct(b.x0 - X0, W),
            top: pct(b.y0 - Y0, H),
            width: pct(b.x1 - b.x0, W),
            rotate: `${hand === 'L' ? -TILT : TILT}deg`,
          }}
        >
          <HalfArt hand={hand} sweep={connecting ? 'fast' : 'idle'} range={{ x0: X0, span: W }} />
        </div>
      ))}
    </div>
  )
}
