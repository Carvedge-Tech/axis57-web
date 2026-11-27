import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'
import zhCN from './locales/zh-CN.json'
import { FALLBACK_LANGUAGE, LANGUAGES, matchLanguage } from './languages'

export const resources = {
  en: { translation: en },
  'zh-CN': { translation: zhCN },
} as const

export const STORAGE_KEY = 'axis57.lang'

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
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

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng
})

export default i18n
