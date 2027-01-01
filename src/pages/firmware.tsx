import { motion } from 'framer-motion'
import { ArrowUpCircle, CheckCircle2, Cpu, Download, ExternalLink, HelpCircle, Plug } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { UpdateDialog } from '@/components/firmware/update-dialog'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useDeviceState, useDeviceStore } from '@/device/context'
import { reportedVersion, usbTarget } from '@/device/store'
import { imageFor, loadManifest, type FwFile, type FwManifest } from '@/firmware/manifest'
import { useFirmwareUpdater } from '@/firmware/updater'
import { updateState, type UpdateState } from '@/firmware/version'
import { hardwareName } from '@/lib/format'
import { Hw, Link, Target } from '@/protocol/constants'
import { cn } from '@/lib/utils'

const PUBLIC_RELEASE_URL = 'https://github.com/Carvedge-Tech/axis57-web/releases/tag/firmware-latest'

const BOARD_TARGET = { dongle: Target.DONGLE, left: Target.LEFT, right: Target.RIGHT } as const
/** Hardware of a board when it did not report it (old firmware): the axis57 boards. */
const DEFAULT_HW = [Hw.DONGLE, Hw.LEFT, Hw.RIGHT]

function useManifest() {
  const [m, setM] = useState<FwManifest | null | undefined>(undefined)
  useEffect(() => {
    let live = true
    void loadManifest().then((x) => live && setM(x))
    return () => {
      live = false
    }
  }, [])
  return m
}

const BADGE: Record<UpdateState, { icon: typeof CheckCircle2; cls: string }> = {
  current: { icon: CheckCircle2, cls: 'text-ok' },
  update: { icon: ArrowUpCircle, cls: 'text-sys' },
  optional: { icon: ArrowUpCircle, cls: 'text-muted-foreground' },
  newer: { icon: CheckCircle2, cls: 'text-muted-foreground' },
  unknown: { icon: HelpCircle, cls: 'text-muted-foreground' },
}

export function FirmwarePage() {
  const { t, i18n } = useTranslation()
  const lang = i18n.language.startsWith('zh') ? 'zh' : 'en'
  const store = useDeviceStore()
  const device = useDeviceState()
  const { conn, info, status, demo } = device
  useEffect(() => store.watchFirmwareUsb(), [store])
  const manifest = useManifest()
  const [up, updater] = useFirmwareUpdater()
  const connected = conn === 'connected'
  const onUsb = connected ? usbTarget(device) : null
  const targets = onUsb === null ? [Target.DONGLE, Target.LEFT, Target.RIGHT] : [onUsb]

  const row = (target: number) => {
    const i = info[target]
    const version = reportedVersion(device, target)
    const hw = i?.present && i.hw ? i.hw : DEFAULT_HW[target]
    const image = imageFor(manifest ?? null, hw)
    const online =
      target === onUsb ||
      (onUsb === null && (target === Target.DONGLE ? connected : status?.half[target - 1].link === Link.UP))
    const state = updateState(version, image ? manifest?.version : null, image?.recommended)
    const upgrade = state === 'update' || state === 'optional'
    const b = BADGE[state]
    const Icon = b.icon
    return (
      <motion.div
        key={target}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: target * 0.04 }}
        className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center"
        data-testid={`fw-row-${target}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 font-medium">
            {t(`overview.target.${target}`)}
            {!online && connected && (
              <Badge variant="outline" className="text-muted-foreground font-normal">
                {t('overview.link.offline')}
              </Badge>
            )}
          </div>
          <div className="text-muted-foreground mt-0.5 text-xs">
            {hw === Hw.DONGLE ? t('app.name') : hardwareName(hw)}
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm sm:w-64">
          <Icon className={cn('size-4 shrink-0', b.cls)} />
          <span className="tabular-nums" data-testid={`fw-version-${target}`}>
            {connected ? (version ?? t('firmware.notReported')) : '–'}
          </span>
          <span className="text-muted-foreground text-xs" data-testid={`fw-state-${target}`}>
            {connected && version && image
              ? t(`firmware.state.${state}`, { version: manifest?.version })
              : ''}
          </span>
        </div>
        <Button
          variant={state === 'update' ? 'default' : 'outline'}
          size="sm"
          disabled={!online || updater.busy}
          data-testid={`fw-update-${target}`}
          onClick={() =>
            updater.begin(target, {
              connected: true,
              fromVersion: version,
              // An older bundle requires an explicit choice in the dialog.
              image: state === 'newer' ? undefined : (image ?? undefined),
              hw,
            })
          }
        >
          {t(upgrade ? 'firmware.update' : 'firmware.install')}
        </Button>
      </motion.div>
    )
  }

  const [latest, ...history] = manifest?.changes ?? []
  const files = manifest?.files ?? []
  const byTarget = (tg: FwFile['target']) => files.filter((f) => f.target === tg)

  return (
    <div data-testid="firmware-page">
      <PageHeader title={t('firmware.title')} description={t('firmware.description')} />

      <div className="space-y-8">
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-4">
            <h2 className="font-heading text-[15px] font-semibold">{t('firmware.yours')}</h2>
            <span className="text-muted-foreground text-xs" data-testid="fw-latest">
              {manifest === undefined
                ? ''
                : manifest
                  ? t('firmware.latest', { version: manifest.version, date: manifest.date })
                  : t('firmware.noBundle')}
            </span>
          </div>
          {latest && (
            <div
              className="bg-muted/50 mb-4 rounded-xl px-4 py-3 text-sm leading-relaxed"
              data-testid="fw-changes"
            >
              <p lang={lang}>
                <span className="mr-2 font-semibold tabular-nums">{latest.version}</span>
                {latest[lang]}
              </p>
              {history.length > 0 && (
                <details className="mt-2">
                  <summary className="text-muted-foreground hover:text-foreground w-fit cursor-pointer text-xs font-medium">
                    {t('firmware.history')}
                  </summary>
                  <dl
                    className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t pt-3 text-xs leading-relaxed"
                    lang={lang}
                  >
                    {history.map((change) => (
                      <div key={change.version} className="contents">
                        <dt className="font-medium tabular-nums">{change.version}</dt>
                        <dd className="text-muted-foreground">{change[lang]}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </div>
          )}
          {connected ? (
            <>
              <div className="bg-card ring-foreground/10 divide-border/70 divide-y rounded-2xl ring-1">
                {targets.map(row)}
              </div>
              {onUsb !== null && (
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <p
                    className="text-muted-foreground flex-1 text-xs leading-relaxed"
                    data-testid="fw-usb-only"
                  >
                    {t('firmware.usbOnly')}
                  </p>
                  {!demo && (
                    <Button
                      variant="outline"
                      size="sm"
                      data-testid="fw-switch-usb"
                      disabled={up.open}
                      onClick={() => void store.connect().catch(() => {})}
                    >
                      <Plug />
                      {t('firmware.switchUsb')}
                    </Button>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="bg-card ring-foreground/10 flex flex-col items-start gap-3 rounded-2xl p-5 ring-1 sm:flex-row sm:items-center">
              <Plug className="text-muted-foreground size-5 shrink-0" />
              <p className="text-muted-foreground flex-1 text-sm leading-relaxed">
                {t('firmware.connectFirst')}
              </p>
              <Button
                variant="outline"
                size="sm"
                disabled={conn === 'connecting' || up.open}
                onClick={() => void store.connect().catch(() => {})}
              >
                {t(conn === 'connecting' ? 'connection.connecting' : 'connection.connect')}
              </Button>
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-heading mb-1 text-[15px] font-semibold">
                {t('firmware.manualTitleSection')}
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed">{t('firmware.manualIntro')}</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={
                <a href={PUBLIC_RELEASE_URL} target="_blank" rel="noreferrer" data-testid="fw-release-page" />
              }
            >
              <ExternalLink />
              {t('firmware.releasePage')}
            </Button>
          </div>
          {files.length ? (
            <div className="bg-card ring-foreground/10 divide-border/70 divide-y rounded-2xl ring-1">
              {(['dongle', 'left', 'right'] as const).flatMap((tg) =>
                byTarget(tg).map((f) => (
                  <div
                    key={f.name}
                    className="flex flex-wrap items-center gap-3 px-5 py-3"
                    data-testid={`fw-file-${f.name}`}
                  >
                    <Cpu className="text-muted-foreground size-4 shrink-0" />
                    <div className="min-w-0 flex-[1_1_20rem]">
                      <div className="truncate text-sm font-medium">{f.name}</div>
                      <div className="text-muted-foreground text-xs">
                        {t(`overview.target.${BOARD_TARGET[tg]}`)} · {Math.round(f.size / 1024)} KB
                      </div>
                      <div className="text-muted-foreground mt-1 text-[10px] leading-relaxed">
                        <span>{t('firmware.sha256')}:</span>{' '}
                        <code className="break-all font-mono" data-testid={`fw-sha256-${f.name}`}>
                          {f.sha256}
                        </code>
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      nativeButton={false}
                      render={
                        <a
                          href={`${import.meta.env.BASE_URL}firmware/${f.name}`}
                          download
                          data-testid={`fw-download-${f.name}`}
                        />
                      }
                    >
                      <Download />
                      {t('firmware.download')}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={updater.busy}
                      onClick={() =>
                        updater.begin(BOARD_TARGET[f.target], {
                          connected: false,
                          fromVersion: null,
                          image: f,
                          hw: f.hw,
                        })
                      }
                    >
                      {t('firmware.install')}
                    </Button>
                  </div>
                )),
              )}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm">
              {manifest === undefined ? '' : t('firmware.noBundleHint')}
            </p>
          )}
        </section>
      </div>

      <UpdateDialog
        files={files}
        bundled={up.open ? imageForTarget(manifest ?? null, up.target, info) : null}
      />
    </div>
  )
}

function imageForTarget(
  m: FwManifest | null,
  target: number,
  info: ReturnType<typeof useDeviceState>['info'],
) {
  const i = info[target]
  return imageFor(m, i?.present && i.hw ? i.hw : DEFAULT_HW[target])
}
