import { motion } from 'framer-motion'
import { Info, Plug, RefreshCw, Sparkles, Terminal } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyboardArt } from '@/components/device/keyboard-art'
import { Button } from '@/components/ui/button'
import { useDeviceState, useDeviceStore } from '@/device/context'
import { EASE } from '@/lib/motion'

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
  const reason = error?.match(/^([A-Z_]+): ([A-Z_]+)$/)
  const detail = reason
    ? t('errors.' + reason[2], { defaultValue: error ?? '' }) + ' (' + reason[1] + ')'
    : error
  const busy = conn === 'connecting'
  const onConnect = () => void store.connect().catch(() => {})

  return (
    <div className="flex min-h-[70svh] items-center justify-center" data-testid="connect-page">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE }}
        className="w-full max-w-lg text-center"
      >
        <KeyboardArt connecting={busy} className="mx-auto w-full max-w-md" />
        <h1 className="font-heading mt-8 mb-3 text-3xl font-semibold tracking-tight">{t('connect.title')}</h1>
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
            {error ? t('connect.retrying') : t('connect.reconnecting')}
          </p>
        )}
        {error === 'SWITCHED' ? (
          <p className="text-muted-foreground mt-6 text-sm" role="status">
            {t('connect.switched')}
          </p>
        ) : (
          error && (
            <p className="text-destructive mt-6 text-sm" role="alert">
              {conn === 'reconnecting' ? detail : t('connect.failed', { message: detail })}
            </p>
          )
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
