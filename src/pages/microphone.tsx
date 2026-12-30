import { MicSetup } from '@/components/mic/setup'
import { AlertCircle, Info, Mic, MicOff, Play, Square, Timer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LevelView } from '@/components/mic/level-view'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { CLIP_MS, TEST_SECONDS, useMicTest } from '@/audio/use-mic-test'
import { useDeviceState } from '@/device/context'
import { Link } from '@/protocol/constants'

/** Whole seconds until @p endsAt, re-rendered 4 times a second. */
function useSecondsLeft(endsAt: number | null) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!endsAt) return
    const t = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(t)
  }, [endsAt])
  // eslint-disable-next-line react-hooks/purity -- a clock is the point
  return endsAt ? Math.min(TEST_SECONDS, Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))) : null
}

export function MicrophonePage() {
  const { t } = useTranslation()
  const { status, conn, connectedAt } = useDeviceState()
  // A new route owns a fresh test, including switches between two Bluetooth slots.
  const route = [connectedAt, status?.channel, status?.slot, status?.half[0].link].join('/')
  return (
    <div data-testid="mic-page">
      <PageHeader
        title={t('mic.title')}
        description={conn === 'connected' ? t('mic.description') : 'Bluetooth · USB · 2.4G'}
      />

      {conn === 'connected' && <MicrophoneTest key={route} />}
      <MicSetup />
    </div>
  )
}

function MicrophoneTest() {
  const { t } = useTranslation()
  const { status } = useDeviceState()
  const mic = useMicTest()
  const { state } = mic
  const running = state.phase === 'running'
  const left = useSecondsLeft(running ? state.endsAt : null)
  const leftUp = status?.half[0].link === Link.UP

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <section className="bg-card ring-foreground/10 rounded-2xl p-5 ring-1 md:p-6">
        <LevelView meter={mic.meter} active={running} />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          {running || state.phase === 'starting' ? (
            <Button variant="outline" size="lg" onClick={() => void mic.stop()} data-testid="mic-stop">
              <Square className="fill-current" />
              {t('mic.stop')}
            </Button>
          ) : (
            <Button
              size="lg"
              onClick={() => void mic.start()}
              disabled={!leftUp || !mic.target}
              data-testid="mic-start"
            >
              <Mic />
              {t('mic.start')}
            </Button>
          )}
          {!running && leftUp && (
            <span className="text-muted-foreground text-sm" data-testid="mic-target">
              {state.phase === 'starting' ? t('mic.starting') : (mic.target ?? t('mic.error.device'))}
            </span>
          )}
          {running && (
            <>
              <span
                className="text-muted-foreground flex items-center gap-1.5 text-sm tabular-nums"
                data-testid="mic-left"
              >
                <Timer className="size-4" />
                {t('mic.left', { count: left ?? TEST_SECONDS })}
              </span>
              <span className="text-muted-foreground truncate text-sm" data-testid="mic-label">
                {state.label}
              </span>
            </>
          )}
        </div>
        {!leftUp && state.phase !== 'running' && (
          <p className="text-muted-foreground mt-4 flex items-start gap-2 text-sm" data-testid="mic-offline">
            <MicOff className="mt-0.5 size-4 shrink-0" />
            {t('mic.leftOffline')}
          </p>
        )}
        {state.phase === 'error' && (
          <p
            className="text-destructive mt-4 flex items-start gap-2 text-sm"
            role="alert"
            data-testid="mic-error"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            {t(`mic.error.${state.error}`, { device: mic.target })}
          </p>
        )}
      </section>

      <section className="bg-card ring-foreground/10 flex flex-col rounded-2xl p-5 ring-1">
        <h2 className="font-heading text-[15px] font-semibold">{t('mic.record.title')}</h2>
        <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
          {t('mic.record.description', { seconds: CLIP_MS / 1000 })}
        </p>
        <div className="mt-4">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => void mic.record()}
            disabled={!running || mic.recording}
            data-testid="mic-record"
          >
            {mic.recording ? (
              <>
                <span className="bg-destructive size-2 animate-pulse rounded-full" />
                {t('mic.record.recording')}
              </>
            ) : (
              <>
                <Play />
                {t('mic.record.start', { seconds: CLIP_MS / 1000 })}
              </>
            )}
          </Button>
        </div>
        {mic.clip && (
          <audio controls src={mic.clip} className="mt-4 w-full" data-testid="mic-clip" autoPlay />
        )}
        <div className="text-muted-foreground mt-auto space-y-2 pt-6 text-xs leading-relaxed">
          <p className="flex gap-2">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {t('mic.hint.mode')}
          </p>
          <p className="flex gap-2">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {t('mic.hint.apps')}
          </p>
        </div>
      </section>
    </div>
  )
}
