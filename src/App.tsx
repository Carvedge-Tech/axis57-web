import { MotionConfig } from 'framer-motion'
import { useEffect } from 'react'
import { HashRouter } from 'react-router'
import { AnimatedRoutes } from '@/components/layout/animated-routes'
import { AppShell } from '@/components/layout/app-shell'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DeviceStoreContext } from '@/device/context'
import { deviceStore, type DeviceStore } from '@/device/store'
import { currentEnv, supportProblem, type SupportEnv } from '@/lib/support'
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
                  <AnimatedRoutes />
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
