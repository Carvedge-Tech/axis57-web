/**
 * The keyboard halves fly from the connect page into the overview cards:
 * the connect page remembers where it drew each half, the card animates its
 * half from there (a hand-made FLIP: framer's layoutId did not run across the
 * connect page / overview swap).
 */

export type Hand = 'L' | 'R'

/** Where a half was drawn: centre and unrotated width (px), rotation (deg). */
export interface HalfSpot {
  cx: number
  cy: number
  width: number
  rotate: number
  at: number // Date.now() when measured
}

/** A spot older than this when the connection came up is not used. */
export const SPOT_MAX_AGE_MS = 15000

const spots: Partial<Record<Hand, HalfSpot>> = {}

/** The connect page: remember where @p el (one half, rotated by @p rotate) is. */
export function rememberHalf(hand: Hand, el: HTMLElement, rotate: number) {
  const r = el.getBoundingClientRect()
  if (!el.offsetWidth) return
  spots[hand] = {
    cx: r.left + r.width / 2,
    cy: r.top + r.height / 2,
    width: el.offsetWidth,
    rotate,
    at: Date.now(),
  }
}

/**
 * The overview card: the spot to fly from (null: none measured shortly before
 * @p connectedAt). The card asks only right after connecting.
 */
export function peekHalf(hand: Hand, connectedAt: number | null): HalfSpot | null {
  const s = spots[hand]
  if (!s || connectedAt === null) return null
  return connectedAt - s.at >= -1000 && connectedAt - s.at < SPOT_MAX_AGE_MS ? s : null
}

/** Start values (x, y px; scale; rotate deg) that put a half at @p to back at @p from. */
export function flyFrom(from: HalfSpot, to: { cx: number; cy: number; width: number }) {
  return {
    x: from.cx - to.cx,
    y: from.cy - to.cy,
    scale: to.width > 0 ? from.width / to.width : 1,
    rotate: from.rotate,
  }
}
