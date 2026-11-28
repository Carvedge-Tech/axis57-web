import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import { FALLBACK_LANGUAGE, LANGUAGES, matchLanguage } from './languages'

/** All locales, loaded on demand (only English ships in the first chunk). */
export const LOADERS: Record<string, () => Promise<{ default: object }>> = {
  'zh-CN': () => import('./locales/zh-CN.json'),
  'zh-TW': () => import('./locales/zh-TW.json'),
  ja: () => import('./locales/ja.json'),
  ko: () => import('./locales/ko.json'),
  de: () => import('./locales/de.json'),
  fr: () => import('./locales/fr.json'),
  es: () => import('./locales/es.json'),
  'pt-BR': () => import('./locales/pt-BR.json'),
  ru: () => import('./locales/ru.json'),
}

export const resources = { en: { translation: en } }

/** Make sure @p lng is loaded (call before changeLanguage, done by the menu). */
export async function loadLanguage(lng: string) {
  if (i18n.hasResourceBundle(lng, 'translation') || !LOADERS[lng]) return
  const m = await LOADERS[lng]()
  i18n.addResourceBundle(lng, 'translation', m.default, true, true)
}

export const STORAGE_KEY = 'axis57.lang'

// before init(): the first detection already fires languageChanged
// (screen readers and CJK font selection read <html lang>)
i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
  // detected or chosen language not loaded yet: fetch it, then re-render
  if (!i18n.hasResourceBundle(lng, 'translation') && LOADERS[lng])
    void loadLanguage(lng).then(() => i18n.changeLanguage(lng))
})

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    partialBundledLanguages: true,
    supportedLngs: LANGUAGES.map((l) => l.code),
    fallbackLng: FALLBACK_LANGUAGE,
    nonExplicitSupportedLngs: false,
    interpolation: { escapeValue: false }, // React escapes
    detection: {
      order: ['localStorage', 'navigator'],
      lookupLocalStorage: STORAGE_KEY,
      caches: ['localStorage'],
      convertDetectedLanguage: (lng: string) => matchLanguage(lng),
    },
  })

export default i18n

/** Load every locale (tests). */
export async function loadAllLanguages() {
  await Promise.all(Object.keys(LOADERS).map(loadLanguage))
}
