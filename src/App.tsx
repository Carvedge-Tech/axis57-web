import { HashRouter, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/app-shell'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { currentEnv, supportProblem, type SupportEnv } from '@/lib/support'
import { ConnectPage } from '@/pages/connect'
import { PlaceholderPage } from '@/pages/placeholder'
import { UnsupportedPage } from '@/pages/unsupported'

// Hash routing: GitHub Pages has no SPA fallback for deep links.
export function App({ env = currentEnv() }: { env?: SupportEnv }) {
  const problem = supportProblem(env)

  return (
    <ThemeProvider>
      <TooltipProvider>
        {problem ? (
          <UnsupportedPage problem={problem} />
        ) : (
          <HashRouter>
            <AppShell>
              <Routes>
                <Route path="/" element={<ConnectPage />} />
                <Route path="/keymap" element={<PlaceholderPage titleKey="nav.keymap" />} />
                <Route path="/settings" element={<PlaceholderPage titleKey="nav.settings" />} />
                <Route path="/microphone" element={<PlaceholderPage titleKey="nav.microphone" />} />
                <Route path="/firmware" element={<PlaceholderPage titleKey="nav.firmware" />} />
                <Route path="/about" element={<PlaceholderPage titleKey="nav.about" />} />
              </Routes>
            </AppShell>
          </HashRouter>
        )}
        <Toaster />
      </TooltipProvider>
    </ThemeProvider>
  )
}
