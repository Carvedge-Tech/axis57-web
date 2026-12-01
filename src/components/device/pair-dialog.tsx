import { CheckCircle2, CircleAlert, Loader2, Radio, Usb } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useDeviceStore } from '@/device/context'
import { pairDongle, type PairResult, type PairStep } from '@/device/pair-flow'
import { cn } from '@/lib/utils'

const STEPS: PairStep[] = ['opening', 'binding', 'pairing']

/** Bind a new dongle to dongle slot @p slot (null: closed). */
export function PairDialog({
  slot,
  onClose,
  onDone,
}: {
  slot: number | null
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const store = useDeviceStore()
  const [step, setStep] = useState<PairStep | null>(null)
  const [result, setResult] = useState<PairResult | null>(null)
  const running = step !== null && result === null

  const reset = () => {
    setStep(null)
    setResult(null)
  }

  const start = async () => {
    if (slot === null) return
    setResult(null)
    const r = await pairDongle(
      slot,
      {
        keyboard: store.device,
        openDongle: () => store.openPairDongle().catch(() => null),
        sleep: (ms) => new Promise((res) => setTimeout(res, ms)),
        now: () => Date.now(),
      },
      setStep,
    )
    if (r.ok || r.reason !== 'cancelled') setResult(r)
    else reset()
    if (r.ok) onDone()
  }

  const close = () => {
    if (running) return
    reset()
    onClose()
  }

  const idx = step ? STEPS.indexOf(step) : -1
  return (
    <Dialog open={slot !== null} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-md" data-testid="pair-dialog">
        <DialogHeader>
          <DialogTitle>{t('slots.pair.title', { n: (slot ?? 0) + 1 })}</DialogTitle>
          <DialogDescription className="leading-relaxed">{t('slots.pair.body')}</DialogDescription>
        </DialogHeader>

        {result === null && (step === null || step === 'pick') && (
          <p className="text-muted-foreground flex items-start gap-2 text-sm">
            <Usb className="mt-0.5 size-4 shrink-0" />
            {t('slots.pair.plug')}
          </p>
        )}

        {step && step !== 'pick' && result === null && (
          <ol className="space-y-2 text-sm" data-testid="pair-steps">
            {STEPS.map((s, i) => (
              <li
                key={s}
                className={cn('flex items-center gap-2', i > idx && 'text-muted-foreground')}
                data-testid={`pair-step-${s}`}
                data-state={i < idx ? 'done' : i === idx ? 'active' : 'todo'}
              >
                {i < idx ? (
                  <CheckCircle2 className="text-ok size-4" />
                ) : i === idx ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <span className="size-4" />
                )}
                {t(`slots.pair.step.${s}`)}
              </li>
            ))}
          </ol>
        )}

        {result && (
          <div
            className={cn('flex items-start gap-2 text-sm', result.ok ? 'text-ok' : 'text-destructive')}
            role={result.ok ? 'status' : 'alert'}
            data-testid="pair-result"
          >
            {result.ok ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            ) : (
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
            )}
            <span>
              {result.ok
                ? t(result.replaced ? 'slots.pair.doneReplaced' : 'slots.pair.done', { n: (slot ?? 0) + 1 })
                : result.reason === 'device'
                  ? t(`errors.${result.status}`, { defaultValue: t('errors.generic') })
                  : t(`slots.pair.fail.${result.reason}`)}
            </span>
          </div>
        )}

        <DialogFooter>
          {result?.ok ? (
            <Button onClick={close} data-testid="pair-close">
              {t('slots.pair.ok')}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={close} disabled={running}>
                {t('common.cancel')}
              </Button>
              <Button onClick={() => void start()} disabled={running} data-testid="pair-start">
                {running ? <Loader2 className="animate-spin" /> : <Radio />}
                {result ? t('common.retry') : t('slots.pair.choose')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
