/** UI languages. `code` is the i18next / BCP 47 tag, `name` its own name. */
export interface Language {
  code: string
  name: string
}

export const LANGUAGES: Language[] = [
  { code: 'en', name: 'English' },
  { code: 'zh-CN', name: '简体中文' },
  { code: 'zh-TW', name: '繁體中文' },
  { code: 'ja', name: '日本語' },
  { code: 'ko', name: '한국어' },
  { code: 'de', name: 'Deutsch' },
  { code: 'fr', name: 'Français' },
  { code: 'es', name: 'Español' },
  { code: 'pt-BR', name: 'Português (Brasil)' },
  { code: 'ru', name: 'Русский' },
]

export const FALLBACK_LANGUAGE = 'en'

/** Map a browser tag (zh, zh-Hans-CN, en-GB, pt, ...) to a supported code. */
export function matchLanguage(tag: string | undefined): string {
  if (!tag) return FALLBACK_LANGUAGE
  const t = tag.toLowerCase()
  const codes = LANGUAGES.map((l) => l.code)
  const exact = codes.find((c) => c.toLowerCase() === t)
  if (exact) return exact
  if (t.startsWith('zh')) {
    const traditional = /hant|tw|hk|mo/.test(t)
    const want = traditional ? 'zh-TW' : 'zh-CN'
    if (codes.includes(want)) return want
    return codes.find((c) => c.startsWith('zh')) ?? FALLBACK_LANGUAGE
  }
  const base = t.split('-')[0]
  return codes.find((c) => c.toLowerCase().split('-')[0] === base) ?? FALLBACK_LANGUAGE
}
