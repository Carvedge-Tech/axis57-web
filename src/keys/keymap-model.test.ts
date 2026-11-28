import { describe, expect, it } from 'vitest'
import { BindingType as T } from '@/protocol/constants'
import { DEFAULT_KEYMAP } from './default-keymap'
import { changes, cloneKeymap, exportKeymap, importKeymap, setBinding, writePlan } from './keymap-model'

const key = (u: number) => ({ type: T.KEY, p1: 0, p2: u })

describe('keymap model', () => {
  it('diffs and plans only the changed runs', () => {
    let d = setBinding(DEFAULT_KEYMAP, 0, 12, key(0xe0))
    expect(DEFAULT_KEYMAP[0][12].p2).toBe(0x39) // not mutated
    d = setBinding(d, 0, 13, key(0x05)) // A -> B
    d = setBinding(d, 1, 40, key(0x05))
    expect(changes(DEFAULT_KEYMAP, d)).toEqual([
      { layer: 0, pos: 12 },
      { layer: 0, pos: 13 },
      { layer: 1, pos: 40 },
    ])
    const plan = writePlan(DEFAULT_KEYMAP, d)
    expect(plan.map((c) => [c.layer, c.start, c.bindings.length])).toEqual([
      [0, 12, 2],
      [1, 40, 1],
    ])
  })
  it('splits long runs into 14-binding requests', () => {
    let d = cloneKeymap(DEFAULT_KEYMAP)
    for (let p = 30; p < 54; p++) d = setBinding(d, 1, p, key(0x1e))
    const plan = writePlan(DEFAULT_KEYMAP, d)
    expect(plan.map((c) => [c.start, c.bindings.length])).toEqual([
      [30, 14],
      [44, 10],
    ])
  })
  it('exports and imports round trip', () => {
    const d = setBinding(DEFAULT_KEYMAP, 0, 12, key(0xe0))
    const r = importKeymap(exportKeymap(d), DEFAULT_KEYMAP)
    expect(r.ok && r.applied).toBe(1)
    if (r.ok) expect(changes(d, r.keymap)).toEqual([])
  })
  it('import keeps fixed keys and skips bindings the keyboard refuses', () => {
    const f = JSON.parse(exportKeymap(DEFAULT_KEYMAP))
    f.layers[0][26] = [2, 0, 4] // MO(SYS) -> A: fixed, ignored
    f.layers[0][12] = [1, 0, 0] // TRANS on BASE: refused
    f.layers[0][13] = [3, 0, 0xe9] // Vol+: fine
    const r = importKeymap(JSON.stringify(f), DEFAULT_KEYMAP)
    expect(r).toMatchObject({ ok: true, applied: 1, skipped: 1 })
    if (r.ok) {
      expect(r.keymap[0][26]).toEqual(DEFAULT_KEYMAP[0][26])
      expect(r.keymap[0][13]).toEqual({ type: 3, p1: 0, p2: 0xe9 })
    }
  })
  it('rejects other files', () => {
    expect(importKeymap('nope', DEFAULT_KEYMAP)).toEqual({ ok: false, reason: 'json' })
    expect(importKeymap('{"format":"via"}', DEFAULT_KEYMAP)).toEqual({ ok: false, reason: 'format' })
    expect(importKeymap('{"format":"axis57-keymap","version":1,"layers":[]}', DEFAULT_KEYMAP)).toEqual({
      ok: false,
      reason: 'shape',
    })
  })
})
