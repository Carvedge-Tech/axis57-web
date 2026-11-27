import { ThemeProvider as NextThemes } from 'next-themes'
import type { ReactNode } from 'react'

export const THEME_STORAGE_KEY = 'axis57.theme'

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemes
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey={THEME_STORAGE_KEY}
    >
      {children}
    </NextThemes>
  )
}
