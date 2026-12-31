import { motion } from 'framer-motion'
import { ArrowRight, ChevronDown, CircleHelp, Plug, RefreshCw, Terminal } from 'lucide-react'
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
  const [help, setHelp] = useState<'connection' | 'linux' | null>(null)
  const reason = error?.match(/^([A-Z_]+): ([A-Z_]+)$/)
  const detail = reason
    ? t('errors.' + reason[2], { defaultValue: error ?? '' }) + ' (' + reason[1] + ')'
    : error
  const busy = conn === 'connecting'
  const onConnect = () => void store.connect().catch(() => {})

  return (
    <div className="flex min-h-[calc(100svh-132px)] items-center justify-center" data-testid="connect-page">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EASE }}
        className="w-full max-w-3xl text-center"
      >
        <KeyboardArt connecting={busy} className="mx-auto w-full max-w-md" />
        <h1 className="font-heading mt-6 mb-3 text-[28px] leading-tight font-semibold tracking-[-0.035em] sm:text-[34px]">
          {t('connect.title')}
        </h1>
        <p className="text-muted-foreground mx-auto mb-6 max-w-[490px] text-[15px] leading-relaxed text-balance">
          {t('connect.body')}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button
            size="lg"
            onClick={onConnect}
            disabled={busy}
            data-testid="connect-button"
            className="h-10 gap-2 px-5"
          >
            <Plug className="size-4" />
            {busy ? t('connection.connecting') : t('connection.connect')}
          </Button>
          <Button
            variant="outline"
            size="lg"
            disabled={busy}
            className="h-10 gap-2 px-5"
            onClick={() => void store.connectDemo()}
            data-testid="demo-button"
            title={t('connect.demoHint')}
          >
            {t('connect.demo')}
            <ArrowRight className="size-3.5" />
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

        <div className="text-muted-foreground mt-6 flex flex-wrap justify-center gap-x-5 gap-y-1 text-[13px]">
          <button
            type="button"
            aria-expanded={help === 'connection'}
            aria-controls="connect-help"
            className="group hover:text-foreground flex cursor-pointer items-center gap-1.5 py-1.5"
            onClick={() => setHelp(help === 'connection' ? null : 'connection')}
          >
            <CircleHelp className="size-3.5" />
            {t('connect.help')}
            <ChevronDown className="size-3 transition-transform group-aria-expanded:rotate-180" />
          </button>
          {isLinux() && (
            <button
              type="button"
              aria-expanded={help === 'linux'}
              aria-controls="linux-help"
              className="group hover:text-foreground flex cursor-pointer items-center gap-1.5 py-1.5"
              onClick={() => setHelp(help === 'linux' ? null : 'linux')}
            >
              <Terminal className="size-3.5" />
              {t('connect.linuxRule')}
              <ChevronDown className="size-3 transition-transform group-aria-expanded:rotate-180" />
            </button>
          )}
        </div>
        <div className="text-muted-foreground mx-auto max-w-lg text-left text-[13px] leading-relaxed">
          <div
            id="connect-help"
            hidden={help !== 'connection'}
            className="bg-card mt-3 rounded-xl border p-4"
          >
            {t('connect.hintMode')}
          </div>
          {isLinux() && (
            <div id="linux-help" hidden={help !== 'linux'} className="bg-card mt-3 rounded-xl border p-4">
              {t('connect.hintLinux')}
              <pre
                tabIndex={0}
                className="bg-muted text-foreground mt-2 overflow-x-auto rounded-md p-3 font-mono text-xs"
              >
                {`# /etc/udev/rules.d/70-axis57.rules\n${UDEV_RULE}`}
              </pre>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  )
}
