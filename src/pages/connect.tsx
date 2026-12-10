import { motion } from 'framer-motion'
import { Info, Plug, RefreshCw, Sparkles, Terminal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { useDeviceState, useDeviceStore } from '@/device/context'

export const UDEV_RULE =
  'KERNEL=="hidraw*", ATTRS{idVendor}=="2fe3", ATTRS{idProduct}=="570[0-4]", MODE="0660", TAG+="uaccess"'

function isLinux() {
  return /Linux/.test(navigator.userAgent) && !/Android/.test(navigator.userAgent)
}

export function ConnectPage() {
  const { t } = useTranslation()
  const store = useDeviceStore()
  const { conn, error } = useDeviceState()
  const [showRule, setShowRule] = useState(false)
  const busy = conn === 'connecting'
  const onConnect = () => void store.connect().catch(() => {})

  return (
    <div className="flex min-h-[70svh] items-center justify-center" data-testid="connect-page">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-lg text-center"
      >
        <DongleArt />
        <h1 className="font-heading mt-10 mb-3 text-3xl font-semibold tracking-tight">
          {t('connect.title')}
        </h1>
        <p className="text-muted-foreground mx-auto mb-8 max-w-md leading-relaxed">{t('connect.body')}</p>
        <div className="flex flex-col items-center gap-3">
          <Button
            size="lg"
            onClick={onConnect}
            disabled={busy}
            data-testid="connect-button"
            className="h-11 px-6"
          >
            <Plug className="size-4" />
            {busy ? t('connection.connecting') : t('connection.connect')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground"
            onClick={() => void store.connectDemo()}
            data-testid="demo-button"
            title={t('connect.demoHint')}
          >
            <Sparkles className="size-3.5" />
            {t('connect.demo')}
          </Button>
        </div>
        {conn === 'reconnecting' && (
          <p
            className="text-muted-foreground mt-6 flex items-center justify-center gap-2 text-sm"
            data-testid="reconnecting"
          >
            <RefreshCw className="size-4 animate-spin" />
            {t('connect.reconnecting')}
          </p>
        )}
        {error && (
          <p className="text-destructive mt-6 text-sm" role="alert">
            {t('connect.failed', { message: error })}
          </p>
        )}

        <div className="text-muted-foreground mx-auto mt-10 flex max-w-md flex-col gap-3 text-left text-sm">
          <p className="flex gap-2.5">
            <Info className="mt-0.5 size-4 shrink-0" />
            {t('connect.hintMode')}
          </p>
          {isLinux() && (
            <div className="flex gap-2.5">
              <Terminal className="mt-0.5 size-4 shrink-0" />
              <div className="min-w-0 flex-1">
                {t('connect.hintLinux')}{' '}
                <button
                  className="text-foreground underline underline-offset-4"
                  onClick={() => setShowRule((v) => !v)}
                >
                  {t('connect.linuxRule')}
                </button>
                {showRule && (
                  <pre className="bg-muted mt-2 overflow-x-auto rounded-lg p-3 font-mono text-xs">
                    {`# /etc/udev/rules.d/70-axis57.rules\n${UDEV_RULE}`}
                  </pre>
                )}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  )
}

/** Dongle and the two halves, with a soft pulse on the dongle. */
function DongleArt() {
  return (
    <div className="relative mx-auto h-28 w-72" aria-hidden="true">
      <svg viewBox="0 0 288 112" className="absolute inset-0">
        <g className="fill-muted stroke-border" strokeWidth="1">
          <rect x="8" y="34" width="96" height="62" rx="12" transform="rotate(-6 56 65)" />
          <rect x="184" y="34" width="96" height="62" rx="12" transform="rotate(6 232 65)" />
        </g>
        <g className="stroke-muted-foreground/30" strokeWidth="1.5" strokeDasharray="3 5" fill="none">
          <path d="M104 58 Q 124 30 136 24" />
          <path d="M184 58 Q 164 30 152 24" />
        </g>
        <rect x="128" y="6" width="32" height="30" rx="6" className="fill-foreground" />
        <rect x="136" y="0" width="16" height="8" rx="1.5" className="fill-muted-foreground/60" />
        <circle cx="144" cy="24" r="3" className="fill-ok" />
      </svg>
      <motion.span
        className="bg-ok/25 absolute top-[18px] left-1/2 size-3 -translate-x-1/2 rounded-full"
        animate={{ scale: [1, 3.2], opacity: [0.7, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
      />
    </div>
  )
}
