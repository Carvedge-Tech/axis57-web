import {
  AlertCircle,
  Check,
  CircleCheck,
  Cpu,
  Download,
  FileUp,
  HardDrive,
  Loader2,
  RotateCcw,
  Usb,
} from 'lucide-react'
import { CHIPS, familyOfHw } from '@/firmware/uf2'
import { useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Progress } from '@/components/ui/progress'
import type { FwFile } from '@/firmware/manifest'
import { useFirmwareUpdater, type Step } from '@/firmware/updater'
import { Target } from '@/protocol/constants'
import { cn } from '@/lib/utils'

const STEPS: Step[] = ['choose', 'bootloader', 'copy', 'verify']
const stepIndex = (s: Step) => (s === 'writing' ? 2 : s === 'done' ? 4 : STEPS.indexOf(s))

function Stepper({ step }: { step: Step }) {
  const { t } = useTranslation()
  const cur = stepIndex(step)
  return (
    <ol className="mb-2 flex items-center gap-2 text-xs font-medium" data-testid="fw-stepper">
      {STEPS.map((s, i) => (
        <li key={s} className="flex flex-1 items-center gap-2">
          <span
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded-full border text-[11px] transition-colors',
              i < cur && 'bg-foreground text-background border-foreground',
              i === cur && 'border-foreground text-foreground',
              i > cur && 'text-muted-foreground',
            )}
          >
            {i < cur ? <Check className="size-3.5" /> : i + 1}
          </span>
          <span className={cn('hidden sm:inline', i === cur ? 'text-foreground' : 'text-muted-foreground')}>
            {t(`firmware.steps.${s}`)}
          </span>
          {i < STEPS.length - 1 && <span className="bg-border h-px flex-1" />}
        </li>
      ))}
    </ol>
  )
}

function Note({ icon, children, tone }: { icon?: ReactNode; children: ReactNode; tone?: 'error' }) {
  return (
    <p
      className={cn(
        'flex items-start gap-2 text-sm leading-relaxed',
        tone === 'error' ? 'text-destructive' : 'text-muted-foreground',
      )}
      role={tone === 'error' ? 'alert' : undefined}
    >
      <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon ?? <AlertCircle />}</span>
      <span>{children}</span>
    </p>
  )
}

function download(name: string, data: Uint8Array) {
  const url = URL.createObjectURL(
    new Blob([data as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const kb = (n: number) => `${Math.round(n / 1024)} KB`

export function UpdateDialog({ bundled }: { bundled: FwFile | null }) {
  const { t } = useTranslation()
  const [st, up] = useFirmwareUpdater()
  const file = useRef<HTMLInputElement>(null)
  const who = t(`overview.target.${st.target}`)
  const half = st.target !== Target.DONGLE

  const body = () => {
    switch (st.step) {
      case 'choose':
        return (
          <div className="space-y-4">
            {bundled && (
              <button
                type="button"
                onClick={() => void up.useBundled(bundled)}
                className={cn(
                  'hover:border-foreground/30 flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-colors',
                  st.image?.source === 'bundled' && 'border-foreground bg-muted/40',
                )}
                data-testid="fw-use-bundled"
              >
                <Cpu className="text-muted-foreground size-5 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">
                    {t('firmware.bundled', { version: bundled.name.match(/-(v[^-].*)\.uf2$/)?.[1] ?? '' })}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs">
                    {bundled.name} · {kb(bundled.size)}
                  </span>
                </span>
                {st.image?.source === 'bundled' && <CircleCheck className="size-5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => file.current?.click()}
              className={cn(
                'hover:border-foreground/30 flex w-full items-center gap-3 rounded-xl border border-dashed p-4 text-left transition-colors',
                st.image?.source === 'file' && 'border-foreground bg-muted/40 border-solid',
              )}
              data-testid="fw-use-file"
            >
              <FileUp className="text-muted-foreground size-5 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{t('firmware.localFile')}</span>
                <span className="text-muted-foreground block truncate text-xs">
                  {st.image?.source === 'file'
                    ? `${st.image.name} · ${kb(st.image.data.length)}`
                    : t('firmware.localFileHint')}
                </span>
              </span>
              {st.image?.source === 'file' && <CircleCheck className="size-5" />}
            </button>
            <input
              ref={file}
              type="file"
              accept=".uf2"
              className="hidden"
              data-testid="fw-file"
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) void up.useFile(f)
              }}
            />
            {st.loading && (
              <Note icon={<Loader2 className="animate-spin" />}>{t('firmware.loadingImage')}</Note>
            )}
            {st.imageError && (
              <Note tone="error">
                {t(`firmware.imageError.${st.imageError}`, {
                  chip: CHIPS[familyOfHw(st.hw ?? 0)].name,
                })}
              </Note>
            )}
            {st.image?.source === 'file' && !/dongle|left|right/i.test(st.image.name) && (
              <Note>{t('firmware.checkName')}</Note>
            )}
            {st.image?.source === 'file' &&
              new RegExp(half ? 'dongle' : 'left|right', 'i').test(st.image.name) && (
                <Note tone="error">{t('firmware.wrongName', { who })}</Note>
              )}
            <div className="flex justify-end">
              <Button onClick={() => up.next()} disabled={!st.image || st.loading} data-testid="fw-next">
                {t('firmware.next')}
              </Button>
            </div>
          </div>
        )
      case 'bootloader':
        return (
          <div className="space-y-4">
            {half && (
              <div className="bg-muted/40 flex items-start gap-3 rounded-xl p-4 text-sm leading-relaxed">
                <Usb className="mt-0.5 size-5 shrink-0" />
                <span>{t('firmware.cable', { who })}</span>
              </div>
            )}
            <p className="text-sm leading-relaxed">{t(half ? 'firmware.bootHalf' : 'firmware.bootDongle')}</p>
            {st.error && <Note tone="error">{t(`firmware.errors.${st.error}`, { who })}</Note>}
            <div className="text-muted-foreground bg-muted/30 rounded-xl p-4 text-xs leading-relaxed">
              <div className="text-foreground mb-1 font-medium">{t('firmware.manualTitle')}</div>
              {t(half ? 'firmware.manualHalf' : 'firmware.manualDongle')}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button variant="ghost" onClick={() => up.back()}>
                {t('firmware.back')}
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => up.skipBootloader()} data-testid="fw-skip-boot">
                  {t('firmware.alreadyInBoot')}
                </Button>
                {st.connected && (
                  <Button
                    onClick={() => void up.enterBootloader()}
                    disabled={st.loading}
                    data-testid="fw-boot"
                  >
                    {st.loading ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                    {t('firmware.restart')}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )
      case 'copy':
        return (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed">{t('firmware.copyIntro')}</p>
            {up.canWriteDrive && (
              <Button
                size="lg"
                className="w-full"
                onClick={() => void up.copyToDrive()}
                data-testid="fw-pick-drive"
              >
                <HardDrive />
                {t('firmware.pickDrive')}
              </Button>
            )}
            <p className="text-muted-foreground text-xs leading-relaxed">{t('firmware.pickHint')}</p>
            {st.error && <Note tone="error">{t(`firmware.errors.${st.error}`, { who })}</Note>}
            <div className="rounded-xl border p-4">
              <div className="text-sm font-medium">{t('firmware.byHand')}</div>
              <p className="text-muted-foreground mt-1 text-xs leading-relaxed">{t('firmware.byHandHint')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => st.image && download(st.image.name, st.image.data)}
                  data-testid="fw-download"
                >
                  <Download />
                  {t('firmware.download')}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => up.copiedByHand()} data-testid="fw-copied">
                  {t('firmware.copied')}
                </Button>
              </div>
            </div>
            <div>
              <Button variant="ghost" onClick={() => up.back()}>
                {t('firmware.back')}
              </Button>
            </div>
          </div>
        )
      case 'writing':
        return (
          <div className="space-y-3 py-4" data-testid="fw-writing">
            <div className="flex justify-between text-sm">
              <span>{t('firmware.writing')}</span>
              <span className="tabular-nums">{Math.round(st.progress * 100)} %</span>
            </div>
            <Progress value={Math.round(st.progress * 100)} />
            <Note>{t('firmware.dontUnplug')}</Note>
          </div>
        )
      case 'verify':
        return (
          <div className="flex flex-col items-center gap-3 py-8 text-center" data-testid="fw-verify">
            <Loader2 className="text-muted-foreground size-8 animate-spin" />
            <p className="text-sm">{t('firmware.waiting', { who })}</p>
          </div>
        )
      case 'done':
        return (
          <div
            className="flex flex-col items-center gap-3 py-6 text-center"
            data-testid="fw-done"
            data-result={st.result}
          >
            {st.result === 'ok' ? (
              <CircleCheck className="text-ok size-10" />
            ) : (
              <AlertCircle className="text-warn size-10" />
            )}
            <p className="font-medium">
              {st.result === 'ok'
                ? st.newVersion
                  ? t('firmware.done.ok', { who, version: st.newVersion })
                  : t('firmware.done.copied', { who })
                : st.result === 'mismatch'
                  ? t('firmware.done.mismatch', { who, version: st.newVersion ?? '?' })
                  : t('firmware.done.unconfirmed', { who })}
            </p>
            {st.result !== 'ok' && (
              <p className="text-muted-foreground max-w-sm text-sm leading-relaxed">
                {t('firmware.done.unconfirmedHint')}
              </p>
            )}
            <Button className="mt-2" onClick={() => up.close()} data-testid="fw-close">
              {t('firmware.close')}
            </Button>
          </div>
        )
    }
  }

  return (
    <Dialog open={st.open} onOpenChange={(o) => !o && !up.busy && up.close()}>
      <DialogContent className="sm:max-w-lg" data-testid="fw-dialog" showCloseButton={!up.busy}>
        <DialogHeader>
          <DialogTitle>{t('firmware.dialogTitle', { who })}</DialogTitle>
          <DialogDescription>
            {st.fromVersion
              ? t('firmware.dialogFrom', { version: st.fromVersion })
              : t('firmware.dialogNoVersion')}
          </DialogDescription>
        </DialogHeader>
        <Stepper step={st.step} />
        {body()}
      </DialogContent>
    </Dialog>
  )
}
