import { describe, expect, it } from 'vitest'
import { DraftCache } from './drafts'
import { DEFAULT_KEYMAP } from './default-keymap'
import { setBinding } from './keymap-model'
import { BindingType } from '@/protocol/constants'

describe('per-tab drafts', () => {
  it('restores after a refresh only on the same device and forgets discarded edits', () => {
    const key = 'axis57:draft:v1:1234123412341234'
    const edit = setBinding(DEFAULT_KEYMAP, 0, 12, { type: BindingType.KEY, p1: 0, p2: 0x29 })
    new DraftCache().save(key, DEFAULT_KEYMAP, edit)
    const cache = new DraftCache()
    expect(cache.restore(key + '1', DEFAULT_KEYMAP)).toBeNull()
    expect(cache.restore(key, DEFAULT_KEYMAP)?.draft).toEqual(edit)
    cache.save(key, DEFAULT_KEYMAP, DEFAULT_KEYMAP)
    expect(new DraftCache().restore(key, DEFAULT_KEYMAP)).toBeNull()
  })
  it('rejects an invalid stored draft and skips unidentified devices', () => {
    sessionStorage.setItem('broken', '[{"layer":999}]')
    expect(new DraftCache().restore('broken', DEFAULT_KEYMAP)).toBeNull()
    sessionStorage.removeItem('broken')
    expect(new DraftCache().restore(null, DEFAULT_KEYMAP)).toBeNull()
  })
})
