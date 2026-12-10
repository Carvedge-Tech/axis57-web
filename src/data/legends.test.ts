import { describe, expect, it } from 'vitest'
import { BindingType } from '@/protocol/constants'
import { DEFAULT_KEYMAP } from '@/keys/default-keymap'
import { KEYS, legendsOf } from './layout'

// legends.json is the keycap print file (axis57 keycaps/keymap.json). Every key
// printed on layer 1 / 2 must do something there in the default keymap.
describe('keycap legends vs. the default keymap', () => {
  for (const layer of [1, 2] as const) {
    it(`every printed layer ${layer} legend has a binding`, () => {
      const missing = KEYS.filter((k) => {
        const l = legendsOf(k)
        const printed = layer === 1 ? l.l1 : l.l2
        const b = DEFAULT_KEYMAP[layer][k.pos]
        return printed !== undefined && (b.type === BindingType.TRANS || b.type === BindingType.NONE)
      }).map((k) => `${k.hand},${k.row},${k.col}`)
      expect(missing).toEqual([])
    })
  }
})
