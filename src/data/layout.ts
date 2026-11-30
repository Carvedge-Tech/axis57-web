/**
 * Physical layout: switch centres (mm) and firmware positions.
 * Placement follows axis57 tools/keycaps/render.py (place_keys).
 */
import keys from './keys.json'
import legends from './legends.json'

export const PITCH = 19
export const CAP = 18
export const GAP_HALVES = 34
export const HALF_POS = 30
export const POSITIONS = 60
export const LAYERS = 4
export const MIC_POS = 59

export interface KeyGeom {
  pos: number // firmware position
  hand: 'L' | 'R'
  row: number
  col: number
  x: number // centre, mm, both halves placed side by side
  y: number
  mod: boolean // printed on a modifier (darker) cap
}

export const posOf = (hand: 'L' | 'R', row: number, col: number) =>
  (hand === 'L' ? 0 : HALF_POS) + row * 6 + col

const mods = new Set(legends.mod_keys)
const left = keys.filter((k) => k.hand === 'L')
const right = keys.filter((k) => k.hand === 'R')
const offset =
  Math.max(...left.map((k) => k.x)) + CAP / 2 + GAP_HALVES - (Math.min(...right.map((k) => k.x)) - CAP / 2)

export const KEYS: KeyGeom[] = keys
  .map((k) => ({
    pos: posOf(k.hand as 'L' | 'R', k.row, k.col),
    hand: k.hand as 'L' | 'R',
    row: k.row,
    col: k.col,
    x: k.hand === 'L' ? k.x : k.x + offset,
    y: k.y,
    mod: mods.has(`${k.hand},${k.row},${k.col}`),
  }))
  .sort((a, b) => a.pos - b.pos)

export const KEY_BY_POS = new Map(KEYS.map((k) => [k.pos, k]))

export function bounds(ks: KeyGeom[] = KEYS, margin = 0) {
  const xs = ks.map((k) => k.x)
  const ys = ks.map((k) => k.y)
  return {
    x0: Math.min(...xs) - CAP / 2 - margin,
    y0: Math.min(...ys) - CAP / 2 - margin,
    x1: Math.max(...xs) + CAP / 2 + margin,
    y1: Math.max(...ys) + CAP / 2 + margin,
  }
}

/**
 * Case outline of one half. Both halves are the same size (mirrored PCBs):
 * the larger key extent of the two, aligned on the outer edge, like
 * tools/keycaps/render.py draws them. The right half's mic key reaches
 * further in than the left thumb row, so the left outline has room inside.
 */
export function halfOutline(hand: 'L' | 'R', margin = 0) {
  const per = (['L', 'R'] as const).map((h) => bounds(KEYS.filter((k) => k.hand === h)))
  const w = Math.max(...per.map((b) => b.x1 - b.x0)) + 2 * margin
  const y0 = Math.min(...per.map((b) => b.y0)) - margin
  const y1 = Math.max(...per.map((b) => b.y1)) + margin
  const own = per[hand === 'L' ? 0 : 1]
  const x0 = hand === 'L' ? own.x0 - margin : own.x1 + margin - w
  return { x0, y0, x1: x0 + w, y1 }
}

export type LegendSpec = string | string[] | null | undefined
export interface KeyLegends {
  l0?: LegendSpec
  l1?: LegendSpec
  l2?: LegendSpec
}

export function legendsOf(k: KeyGeom): KeyLegends {
  return (legends.keys as Record<string, KeyLegends>)[`${k.hand},${k.row},${k.col}`] ?? {}
}
