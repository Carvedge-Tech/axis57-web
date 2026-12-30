import { describe, expect, it } from 'vitest'
import { capLabel } from './labels'
import { DEFAULT_KEYMAP } from './default-keymap'
import { checkBinding, isEditable } from './rules'

describe('cap labels', () => {
  it('uses the actual slot types and never guesses on older devices', () => {
    const b = { ...DEFAULT_KEYMAP[2][1], p2: 3 }
    expect(capLabel(b)).toMatchObject({ text: '#4' })
    expect(capLabel(b, [1, 1, 1, 1])).toMatchObject({ text: 'BT4' })
    expect(capLabel({ ...b, p2: 4 }, [1, 1, 1, 1, 2])).toMatchObject({ text: 'RF5' })
    expect(capLabel(b, [1, 1, 1, 0])).toMatchObject({ text: '–4' })
  })
  it('labels the default keys', () => {
    expect(capLabel(DEFAULT_KEYMAP[0][0])).toMatchObject({ kind: 'key', parts: ['Esc'] })
    expect(capLabel(DEFAULT_KEYMAP[1][47])).toMatchObject({ kind: 'key', parts: ['Shift', '['] })
    expect(capLabel(DEFAULT_KEYMAP[1][44])).toMatchObject({ kind: 'key', parts: ['→'] })
    expect(capLabel(DEFAULT_KEYMAP[0][56])).toEqual({ kind: 'layer', layer: 1 })
    expect(capLabel(DEFAULT_KEYMAP[0][59])).toEqual({ kind: 'mic', parts: ['Ctrl', 'Alt', 'F16'] })
    expect(capLabel(DEFAULT_KEYMAP[2][1], [1])).toMatchObject({ kind: 'action', text: 'BT1' })
    expect(capLabel(DEFAULT_KEYMAP[2][18])).toMatchObject({ kind: 'consumer', text: '⏮' })
    expect(capLabel(DEFAULT_KEYMAP[1][0])).toEqual({ kind: 'trans' })
  })
})

describe('checkBinding (mirror of ucfg_binding_check)', () => {
  const key = { type: 2, p1: 0, p2: 0xe0 }
  it('allows plain edits and refuses fixed keys', () => {
    expect(checkBinding(0, 12, key, DEFAULT_KEYMAP[0][12])).toBe('ok')
    expect(checkBinding(0, 26, key, DEFAULT_KEYMAP[0][26])).toBe('locked')
    expect(checkBinding(0, 26, DEFAULT_KEYMAP[0][26], DEFAULT_KEYMAP[0][26])).toBe('ok')
    expect(checkBinding(2, 41, key, DEFAULT_KEYMAP[2][41])).toBe('locked') // Mac (SYS + Y)
    expect(checkBinding(2, 4, key, DEFAULT_KEYMAP[2][4])).toBe('locked') // slot 4 (2.4G)
    expect(checkBinding(2, 35, key, DEFAULT_KEYMAP[2][35])).toBe('ok') // slot 5 (SYS + 6)
    expect(checkBinding(3, 12, key, DEFAULT_KEYMAP[3][12])).toBe('locked')
  })
  it('refuses bindings the page may not create', () => {
    expect(checkBinding(0, 12, { type: 1, p1: 0, p2: 0 }, DEFAULT_KEYMAP[0][12])).toBe('invalid')
    expect(checkBinding(1, 12, { type: 1, p1: 0, p2: 0 }, DEFAULT_KEYMAP[1][12])).toBe('ok')
    expect(checkBinding(0, 12, { type: 2, p1: 0, p2: 0x02 }, DEFAULT_KEYMAP[0][12])).toBe('invalid')
    expect(checkBinding(0, 12, { type: 4, p1: 1, p2: 0 }, DEFAULT_KEYMAP[0][12])).toBe('invalid')
    expect(checkBinding(0, 12, { type: 3, p1: 0, p2: 0x400 }, DEFAULT_KEYMAP[0][12])).toBe('invalid')
    expect(checkBinding(1, 12, { type: 10, p1: 10, p2: 7 }, DEFAULT_KEYMAP[1][12])).toBe('ok') // slot 8
    expect(checkBinding(1, 12, { type: 10, p1: 10, p2: 10 }, DEFAULT_KEYMAP[1][12])).toBe('invalid')
    expect(checkBinding(1, 12, { type: 10, p1: 9, p2: 0 }, DEFAULT_KEYMAP[1][12])).toBe('invalid')
  })
  it('editable positions', () => {
    expect(isEditable(0, 12)).toBe(true)
    expect(isEditable(0, 24)).toBe(false)
    expect(isEditable(2, 1)).toBe(false)
    expect(isEditable(0, 1)).toBe(true)
  })
})
