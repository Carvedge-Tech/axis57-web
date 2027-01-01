import { AnimatePresence, motion } from 'framer-motion'
import type { ReactNode } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import { RequireDevice } from '@/components/require-device'
import { EASE } from '@/lib/motion'
import { AboutPage } from '@/pages/about'
import { DiagnosticsPage } from '@/pages/diagnostics'
import { FirmwarePage } from '@/pages/firmware'
import { GuidePage } from '@/pages/guide'
import { KeymapPage } from '@/pages/keymap'
import { MicrophonePage } from '@/pages/microphone'
import { OverviewPage } from '@/pages/overview'
import { SettingsPage } from '@/pages/settings'
import { SlotsPage } from '@/pages/slots'

const device = (page: ReactNode) => <RequireDevice>{page}</RequireDevice>

// Attach only when the incoming route mounts, after the outgoing page fades.
function startPage(node: HTMLDivElement | null) {
  if (node && window.scrollY) window.scrollTo(0, 0)
}

/**
 * The pages with a short cross-fade: the old page fades out (0.1 s), the new
 * one fades in and rises slightly (0.15 s). Keyed by path, so the connect page
 * and the overview (both "/") swap without a page transition.
 */
export function AnimatedRoutes() {
  const location = useLocation()
  return (
    // no initial={false}: framer passes it to every motion element inside the
    // page, and their mount animations (sweeps, keyframe loops) would not play
    <AnimatePresence mode="wait">
      <motion.div
        key={location.pathname}
        ref={startPage}
        data-testid="page"
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0, transition: { duration: 0.15, ease: EASE } }}
        exit={{ opacity: 0, transition: { duration: 0.1 } }}
      >
        <Routes location={location}>
          <Route path="/" element={device(<OverviewPage />)} />
          <Route path="/keymap" element={device(<KeymapPage />)} />
          <Route path="/slots" element={device(<SlotsPage />)} />
          <Route path="/settings" element={device(<SettingsPage />)} />
          <Route path="/microphone" element={<MicrophonePage />} />
          <Route path="/diagnostics" element={device(<DiagnosticsPage />)} />
          <Route path="/firmware" element={<FirmwarePage />} />
          <Route path="/guide" element={<GuidePage />} />
          <Route path="/about" element={<AboutPage />} />
        </Routes>
      </motion.div>
    </AnimatePresence>
  )
}
