import { describe, expect, it } from 'vitest'
import en from './locales/en.json'
import zhCN from './locales/zh-CN.json'
import { matchLanguage } from './languages'

function keys(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  )
}

describe('languages', () => {
  it('maps browser tags to supported codes', () => {
    expect(matchLanguage('zh')).toBe('zh-CN')
    expect(matchLanguage('zh-Hans-CN')).toBe('zh-CN')
    expect(matchLanguage('en-GB')).toBe('en')
    expect(matchLanguage('xx-YY')).toBe('en')
    expect(matchLanguage(undefined)).toBe('en')
  })
  it('every locale has the same keys as English', () => {
    expect(keys(zhCN).sort()).toEqual(keys(en).sort())
  })
})

describe('locale strings', () => {
  it('has no empty strings (i18next shows the key instead)', () => {
    const empty = (o: object, prefix = ''): string[] =>
      Object.entries(o).flatMap(([k, v]) =>
        typeof v === 'object' && v !== null ? empty(v, `${prefix}${k}.`) : v === '' ? [`${prefix}${k}`] : [],
      )
    expect(empty(en)).toEqual([])
    expect(empty(zhCN)).toEqual([])
  })
})
