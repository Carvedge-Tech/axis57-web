export interface Rgb {
  r: number
  g: number
  b: number
}

export const rgb565ToRgb = (value: number): Rgb => {
  const r = (value >>> 11) & 0x1f
  const g = (value >>> 5) & 0x3f
  const b = value & 0x1f
  return {
    r: (r << 3) | (r >>> 2),
    g: (g << 2) | (g >>> 4),
    b: (b << 3) | (b >>> 2),
  }
}

export const rgbTo565 = ({ r, g, b }: Rgb): number =>
  ((Math.round((r * 31) / 255) & 0x1f) << 11) |
  ((Math.round((g * 63) / 255) & 0x3f) << 5) |
  (Math.round((b * 31) / 255) & 0x1f)

export const rgbToHex = ({ r, g, b }: Rgb): string =>
  `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase()

export const rgb565ToHex = (value: number): string => rgbToHex(rgb565ToRgb(value))

export function hexToRgb565(value: string): number | null {
  if (!/^#[0-9a-f]{6}$/i.test(value)) return null
  return rgbTo565({
    r: Number.parseInt(value.slice(1, 3), 16),
    g: Number.parseInt(value.slice(3, 5), 16),
    b: Number.parseInt(value.slice(5, 7), 16),
  })
}

/** Same six-ramp wheel and timing semantics as firmware lp_eval(). */
export function micEffectRgb(
  effect: number,
  colorA: number,
  colorB: number,
  rainbowMs: number,
  blinkMs: number,
  elapsedMs: number,
): Rgb {
  if (effect === 1) {
    const period = Math.max(1, rainbowMs)
    const phase = Math.floor(((elapsedMs % period) * 1536) / period)
    const sector = phase >>> 8
    const x = phase & 0xff
    if (sector === 0) return { r: 255, g: x, b: 0 }
    if (sector === 1) return { r: 255 - x, g: 255, b: 0 }
    if (sector === 2) return { r: 0, g: 255, b: x }
    if (sector === 3) return { r: 0, g: 255 - x, b: 255 }
    if (sector === 4) return { r: x, g: 0, b: 255 }
    return { r: 255, g: 0, b: 255 - x }
  }
  if (effect === 2) {
    const dwell = Math.max(1, blinkMs)
    return rgb565ToRgb(Math.floor(elapsedMs / dwell) % 2 === 0 ? colorA : colorB)
  }
  return rgb565ToRgb(colorA)
}
