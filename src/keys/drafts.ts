import type { Binding } from '@/protocol/codec'
import type { DeviceState } from '@/device/store'
import { Target } from '@/protocol/constants'
import { changes, cloneKeymap, type Keymap } from './keymap-model'
import { sameBinding } from './labels'
import { checkBinding, isEditable } from './rules'

// Only changed keys, scoped to this tab and to the left controller which owns the map.
export function draftKey(state: DeviceState) {
  const owner = state.info[Target.LEFT]
  if (!owner?.present || !/^[0-9a-f]{16}$/i.test(owner.device_id) || /^(0{16}|f{16})$/i.test(owner.device_id))
    return null
  return (state.demo ? 'demo:' : 'axis57:draft:v1:') + owner.device_id
}

function binding(b: Binding | undefined): b is Binding {
  return !!b && [b.type, b.p1, b.p2].every((v) => Number.isInteger(v) && v >= 0 && v <= 65535)
}

export class DraftCache {
  private memory = new Map<string, string | null>()

  save(key: string | null, base: Keymap, draft: Keymap) {
    if (!key) return
    const diff = changes(base, draft).map(({ layer, pos }) => ({
      layer,
      pos,
      before: base[layer][pos],
      after: draft[layer][pos],
    }))
    const value = diff.length ? JSON.stringify(diff) : null
    this.memory.set(key, value)
    if (key.startsWith('demo:')) return
    try {
      if (value) sessionStorage.setItem(key, value)
      else sessionStorage.removeItem(key)
    } catch {
      /* Storage may be disabled. The per-store copy survives a reconnect. */
    }
  }

  restore(key: string | null, base: Keymap) {
    if (!key) return null
    try {
      const raw = this.memory.has(key)
        ? this.memory.get(key)
        : key.startsWith('demo:')
          ? null
          : sessionStorage.getItem(key)
      if (!raw) return null
      const diff = JSON.parse(raw)
      if (!Array.isArray(diff) || diff.length > 240) return null
      const draft = cloneKeymap(base)
      let conflict = false
      for (const { layer, pos, before, after } of diff) {
        if (!Number.isInteger(layer) || !Number.isInteger(pos) || !binding(before) || !binding(after))
          return null
        const current = base[layer]?.[pos]
        if (!current || !isEditable(layer, pos) || checkBinding(layer, pos, after, current) !== 'ok')
          return null
        if (sameBinding(current, after)) continue
        if (!sameBinding(current, before)) conflict = true
        draft[layer][pos] = after
      }
      return { draft, conflict }
    } catch {
      return null
    }
  }
}
