import { MotionConfig } from 'framer-motion'
import { useEffect } from 'react'
import { HashRouter, Route, Routes } from 'react-router'
import { AppShell } from '@/components/layout/app-shell'
import { RequireDevice } from '@/components/require-device'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DeviceStoreContext } from '@/device/context'
import { deviceStore, type DeviceStore } from '@/device/store'
import { currentEnv, supportProblem, type SupportEnv } from '@/lib/support'
import { FirmwarePage } from '@/pages/firmware'
import { KeymapPage } from '@/pages/keymap'
import { MicrophonePage } from '@/pages/microphone'
import { OverviewPage } from '@/pages/overview'
import { AboutPage } from '@/pages/about'
import { GuidePage } from '@/pages/guide'
import { SettingsPage } from '@/pages/settings'
import { SlotsPage } from '@/pages/slots'
import { UnsupportedPage } from '@/pages/unsupported'

// Hash routing: GitHub Pages has no SPA fallback for deep links.
export function App({ env = currentEnv(), store = deviceStore }: { env?: SupportEnv; store?: DeviceStore }) {
  const problem = supportProblem(env)

  useEffect(() => {
    if (problem) return
    // ?demo: start with the simulated keyboard (e2e tests, screenshots)
    if (new URLSearchParams(window.location.search).has('demo')) void store.connectDemo()
    else void store.autoConnect()
  }, [problem, store])

  return (
    <DeviceStoreContext.Provider value={store}>
      <MotionConfig reducedMotion="user">
        <ThemeProvider>
          <TooltipProvider>
            {problem ? (
              <UnsupportedPage problem={problem} />
            ) : (
              <HashRouter>
                <AppShell>
                  <Routes>
                    <Route
                      path="/"
                      element={
                        <RequireDevice>
                          <OverviewPage />
                        </RequireDevice>
                      }
                    />
                    <Route
                      path="/keymap"
                      element={
                        <RequireDevice>
                          <KeymapPage />
                        </RequireDevice>
                      }
                    />
                    <Route
                      path="/slots"
                      element={
                        <RequireDevice>
                          <SlotsPage />
                        </RequireDevice>
                      }
                    />
                    <Route
                      path="/settings"
                      element={
                        <RequireDevice>
                          <SettingsPage />
                        </RequireDevice>
                      }
                    />
                    <Route
                      path="/microphone"
                      element={
                        <RequireDevice>
                          <MicrophonePage />
                        </RequireDevice>
                      }
                    />
                    <Route path="/firmware" element={<FirmwarePage />} />
                    <Route path="/guide" element={<GuidePage />} />
                    <Route path="/about" element={<AboutPage />} />
                  </Routes>
                </AppShell>
              </HashRouter>
            )}
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
      </MotionConfig>
    </DeviceStoreContext.Provider>
  )
}
