/** Editing a keymap: diff, write plan, import / export. Pure functions. */
import type { Binding } from '@/protocol/codec'
import { KM_MAX } from '@/protocol/constants'
import { sameBinding } from './labels'
import { checkBinding, isEditable } from './rules'

export type Keymap = Binding[][] // [layer][pos]

export const cloneKeymap = (m: Keymap): Keymap => m.map((l) => l.map((b) => ({ ...b })))

export function setBinding(m: Keymap, layer: number, pos: number, b: Binding): Keymap {
  const next = m.slice()
  next[layer] = m[layer].slice()
  next[layer][pos] = { ...b }
  return next
}

export interface KeyRef {
  layer: number
  pos: number
}

export function changes(base: Keymap, draft: Keymap): KeyRef[] {
  const out: KeyRef[] = []
  draft.forEach((l, layer) =>
    l.forEach((b, pos) => !sameBinding(b, base[layer][pos]) && out.push({ layer, pos })),
  )
  return out
}

export interface WriteChunk {
  layer: number
  start: number
  bindings: Binding[]
}

/** KEYMAP_WRITE requests for the changed positions: contiguous runs, at most 14 each. */
export function writePlan(base: Keymap, draft: Keymap): WriteChunk[] {
  const out: WriteChunk[] = []
  for (let layer = 0; layer < draft.length; layer++) {
    let pos = 0
    while (pos < 60) {
      if (sameBinding(draft[layer][pos], base[layer][pos])) {
        pos++
        continue
      }
      const start = pos
      while (pos < 60 && pos - start < KM_MAX && !sameBinding(draft[layer][pos], base[layer][pos])) pos++
      out.push({ layer, start, bindings: draft[layer].slice(start, pos).map((b) => ({ ...b })) })
    }
  }
  return out
}

// ---- import / export -------------------------------------------------------------------

export const EXPORT_FORMAT = 'axis57-keymap'

export interface KeymapFile {
  format: typeof EXPORT_FORMAT
  version: 1
  layers: [number, number, number][][] // [type, p1, p2]
}

export function exportKeymap(m: Keymap): string {
  const f: KeymapFile = {
    format: EXPORT_FORMAT,
    version: 1,
    layers: m.map((l) => l.map((b) => [b.type, b.p1, b.p2])),
  }
  // one layer per line keeps the file diff-friendly
  return `{\n  "format": "${f.format}",\n  "version": 1,\n  "layers": [\n${f.layers
    .map((l) => `    ${JSON.stringify(l)}`)
    .join(',\n')}\n  ]\n}\n`
}

export type ImportResult =
  | { ok: true; keymap: Keymap; applied: number; skipped: number }
  | { ok: false; reason: 'json' | 'format' | 'shape' }

/**
 * Apply a file to @p current: only editable positions, only bindings the
 * keyboard accepts; fixed keys keep what they are.
 */
export function importKeymap(text: string, current: Keymap): ImportResult {
  let f: unknown
  try {
    f = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'json' }
  }
  const o = f as Partial<KeymapFile>
  if (!o || o.format !== EXPORT_FORMAT || o.version !== 1) return { ok: false, reason: 'format' }
  if (!Array.isArray(o.layers) || o.layers.length !== current.length) return { ok: false, reason: 'shape' }
  const next = cloneKeymap(current)
  let applied = 0
  let skipped = 0
  for (let layer = 0; layer < current.length; layer++) {
    const l = o.layers[layer]
    if (!Array.isArray(l) || l.length !== 60) return { ok: false, reason: 'shape' }
    for (let pos = 0; pos < 60; pos++) {
      const e = l[pos]
      if (
        !Array.isArray(e) ||
        e.length !== 3 ||
        !e.every((x) => Number.isInteger(x) && x >= 0 && x <= 0xffff)
      )
        return { ok: false, reason: 'shape' }
      const b = { type: e[0], p1: e[1], p2: e[2] }
      if (!isEditable(layer, pos)) continue
      if (checkBinding(layer, pos, b, current[layer][pos]) !== 'ok') {
        skipped++
        continue
      }
      if (!sameBinding(b, current[layer][pos])) applied++
      next[layer][pos] = b
    }
  }
  return { ok: true, keymap: next, applied, skipped }
}
