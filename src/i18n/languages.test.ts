import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { LANGUAGES, matchLanguage } from './languages'

type Tree = { [k: string]: string | Tree }
const flat = (o: Tree, p = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'string' ? [[p + k, v] as [string, string]] : flat(v, `${p}${k}.`),
  )
const PLURAL = /_(zero|one|two|few|many|other)$/
const base = (k: string) => k.replace(PLURAL, '')
const vars = (s: string) =>
  [...s.matchAll(/\{\{(\w+)\}\}/g)]
    .map((m) => m[1])
    .filter((v) => v !== 'count')
    .sort()

const bundle = (c: string) => i18n.getResourceBundle(c, 'translation') as Tree
const en = flat(bundle('en'))
const enBase = new Map(en.map(([k, v]) => [base(k), v]))
const plurals = [...new Set(en.filter(([k]) => PLURAL.test(k)).map(([k]) => base(k)))]

describe('languages', () => {
  it('maps browser tags to supported codes', () => {
    expect(matchLanguage('zh')).toBe('zh-CN')
    expect(matchLanguage('zh-Hans-CN')).toBe('zh-CN')
    expect(matchLanguage('zh-HK')).toBe('zh-TW')
    expect(matchLanguage('zh-Hant')).toBe('zh-TW')
    expect(matchLanguage('pt')).toBe('pt-BR')
    expect(matchLanguage('pt-PT')).toBe('pt-BR')
    expect(matchLanguage('de-AT')).toBe('de')
    expect(matchLanguage('ja-JP')).toBe('ja')
    expect(matchLanguage('en-GB')).toBe('en')
    expect(matchLanguage('xx-YY')).toBe('en')
    expect(matchLanguage(undefined)).toBe('en')
  })

  it('has a resource bundle for every listed language', () => {
    for (const { code } of LANGUAGES) expect(i18n.hasResourceBundle(code, 'translation'), code).toBe(true)
  })

  for (const { code } of LANGUAGES) {
    describe(code, () => {
      const loc = flat(bundle(code))
      const have = new Map(loc.map(([k, v]) => [base(k), v]))

      it('has every key of English and no others', () => {
        expect([...have.keys()].sort()).toEqual([...enBase.keys()].sort())
      })
      it('keeps the {{placeholders}}', () => {
        for (const [k, v] of loc) expect(vars(v), `${code}: ${k}`).toEqual(vars(enBase.get(base(k))!))
      })
      it('has no empty strings', () => {
        expect(loc.filter(([, v]) => v === '').map(([k]) => k)).toEqual([])
      })
      it('does not expose component models', () => {
        expect(loc.filter(([, v]) => /nrf|52833|52840|pro micro/i.test(v)).map(([k]) => k)).toEqual([])
      })
      it('has every plural form the language uses', () => {
        const forms = new Intl.PluralRules(code).resolvedOptions().pluralCategories
        const keys = new Set(loc.map(([k]) => k))
        for (const p of plurals)
          for (const f of forms) expect(keys.has(`${p}_${f}`), `${code}: ${p}_${f}`).toBe(true)
      })
    })
  }

  it('picks Russian plural forms', async () => {
    await i18n.changeLanguage('ru')
    expect(i18n.t('keymap.unsaved', { count: 1 })).toBe('1 несохранённое изменение')
    expect(i18n.t('keymap.unsaved', { count: 3 })).toBe('3 несохранённых изменения')
    expect(i18n.t('keymap.unsaved', { count: 5 })).toBe('5 несохранённых изменений')
    await i18n.changeLanguage('en')
  })
})
