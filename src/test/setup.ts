import '@testing-library/jest-dom/vitest'
import { loadAllLanguages } from '@/i18n'

await loadAllLanguages()

// jsdom lacks matchMedia (next-themes, motion).
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

// jsdom has no canvas: return no context instead of logging "not implemented"
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
