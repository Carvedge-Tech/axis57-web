import { describe, expect, it } from 'vitest'
import { KEY_BY_CODE, KEY_USAGES, Mod, comboFromEvent, comboParts, keyLabel, makeHotkey } from './hid'

describe('hid usages', () => {
  it('has unique usages and codes', () => {
    expect(new Set(KEY_USAGES.map((k) => k.usage)).size).toBe(KEY_USAGES.length)
    const codes = KEY_USAGES.filter((k) => k.code).map((k) => k.code)
    expect(new Set(codes).size).toBe(codes.length)
  })
  it('maps the standard usages', () => {
    expect(KEY_BY_CODE.get('KeyA')?.usage).toBe(0x04)
    expect(KEY_BY_CODE.get('Digit0')?.usage).toBe(0x27)
    expect(KEY_BY_CODE.get('F16')?.usage).toBe(0x6b)
    expect(KEY_BY_CODE.get('MetaLeft')?.usage).toBe(0xe3)
    expect(keyLabel(0x29)).toBe('Esc')
  })
  it('builds a combination from held modifiers', () => {
    const held = new Set(['ControlLeft', 'AltRight'])
    expect(comboFromEvent({ code: 'F16' }, held)).toEqual({ mods: Mod.LCTL | Mod.RALT, usage: 0x6b })
    expect(comboFromEvent({ code: 'ShiftLeft' }, held)).toBeNull()
    expect(comboParts(Mod.LCTL | Mod.LALT, 0x6b)).toEqual(['Ctrl', 'Alt', 'F16'])
    expect(makeHotkey(0x05, 0x6b)).toBe(0x056b)
  })
})
