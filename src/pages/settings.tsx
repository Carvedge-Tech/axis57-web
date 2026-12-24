import { AlertTriangle, Apple, Keyboard, Mic, Moon, RotateCcw, Timer } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { HotkeyField } from '@/components/hotkey-field'
import { PageHeader } from '@/components/page-header'
import { Segmented } from '@/components/segmented'
import { SettingRow, SettingsSection } from '@/components/settings-section'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { DeviceError } from '@/device/client'
import { useDeviceState, useDeviceStore } from '@/device/context'
import { useSettings } from '@/device/use-settings'
import { Link, MAC_UNKNOWN, MacState, Setting } from '@/protocol/constants'
import { SETTING_BY_ID } from '@/protocol/settings'
import { micEffectRgb, hexToRgb565, rgb565ToHex, rgbToHex } from '@/lib/color'
import { cn } from '@/lib/utils'

function useErrorToast() {
  const { t } = useTranslation()
  return useCallback(
    (e: unknown) => {
      const status = e instanceof DeviceError ? e.status : 'UNKNOWN'
      toast.error(t(`errors.${status}`, { defaultValue: t('errors.generic') }))
    },
    [t],
  )
}

/** Slider that shows its value while dragging and sends it on release. */
function ValueSlider({
  id,
  value,
  onCommit,
  step,
  format,
  testId,
  min,
  max,
  children,
}: {
  id: number
  value: number
  onCommit: (v: number) => void
  step: number
  format: (v: number) => ReactNode
  testId: string
  min?: number
  max?: number
  children?: (v: number) => ReactNode
}) {
  const meta = SETTING_BY_ID.get(id)!
  const [drag, setDrag] = useState<number | null>(null)
  const v = drag ?? value
  return (
    <div className="flex w-full items-center gap-4 sm:w-80" data-testid={testId}>
      {children?.(v)}
      <Slider
        className="flex-1"
        min={min ?? meta.min}
        max={max ?? meta.max}
        step={step}
        value={[v]}
        aria-label={testId}
        onValueChange={(x) => setDrag(Array.isArray(x) ? x[0] : (x as number))}
        onValueCommitted={(x) => {
          const n = Array.isArray(x) ? x[0] : (x as number)
          setDrag(null)
          onCommit(n)
        }}
      />
      <span className="w-16 text-right text-sm font-medium tabular-nums" data-testid={`${testId}-value`}>
        {format(v)}
      </span>
    </div>
  )
}

function ColorField({
  label,
  value,
  onCommit,
  testId,
}: {
  label: string
  value: number
  onCommit: (value: number) => void
  testId: string
}) {
  const hex = rgb565ToHex(value)
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? hex

  const commitHex = (next: string) => {
    const normalized = next.toUpperCase()
    const encoded = hexToRgb565(next)
    setDraft(encoded === null ? normalized : null)
    if (encoded !== null) onCommit(encoded)
  }

  return (
    <div className="flex items-center gap-2" data-testid={testId}>
      <input
        type="color"
        value={hex}
        aria-label={label}
        className="border-input h-9 w-12 cursor-pointer rounded-md border bg-transparent p-1"
        onChange={(e) => {
          const encoded = hexToRgb565(e.currentTarget.value)
          if (encoded !== null) {
            setDraft(null)
            onCommit(encoded)
          }
        }}
      />
      <input
        value={text}
        aria-label={`${label} HEX`}
        spellCheck={false}
        className="border-input bg-background h-9 w-28 rounded-md border px-2 font-mono text-sm uppercase"
        onChange={(e) => commitHex(e.currentTarget.value)}
        onBlur={() => setDraft(null)}
      />
    </div>
  )
}

function MicLedPreview({
  effect,
  colorA,
  colorB,
  rainbowMs,
  blinkMs,
  label,
}: {
  effect: number
  colorA: number
  colorB: number
  rainbowMs: number
  blinkMs: number
  label: string
}) {
  const [now, setNow] = useState(() => performance.now())

  useEffect(() => {
    if (effect === 0) return
    const timer = window.setInterval(() => setNow(performance.now()), 40)
    return () => window.clearInterval(timer)
  }, [effect])

  const color = rgbToHex(micEffectRgb(effect, colorA, colorB, rainbowMs, blinkMs, now))
  return (
    <div className="flex items-center gap-3" role="img" aria-label={label} data-testid="mic-led-preview">
      {[0, 1].map((half) => (
        <span
          key={half}
          className="ring-foreground/15 block size-8 rounded-full shadow-inner ring-1"
          style={{ backgroundColor: color }}
        />
      ))}
    </div>
  )
}

const SLEEP_OPTIONS = [5, 10, 15, 30, 60, 120, 240, 0]

export function SettingsPage() {
  const { t } = useTranslation()
  const store = useDeviceStore()
  const { status } = useDeviceState()
  const fail = useErrorToast()
  const { values, loadError, set, reset, reload } = useSettings(fail)
  const [confirmReset, setConfirmReset] = useState(false)

  const seconds = (ms: number) => t('settings.seconds', { value: (ms / 1000).toFixed(1) })
  const millis = (ms: number) => t('settings.millis', { value: ms })

  const setMac = (target: number, state: number) =>
    store.device.request('SET_MAC', { target, state }).then(() => store.refreshStatus(), fail)

  if (loadError) {
    return (
      <div>
        <PageHeader title={t('settings.title')} />
        <div className="bg-card ring-foreground/10 rounded-2xl p-8 text-center ring-1" role="alert">
          <p className="text-muted-foreground mb-4 text-sm">
            {t(`errors.${loadError.status}`, { defaultValue: t('errors.generic') })}
          </p>
          <Button variant="outline" onClick={() => void reload()}>
            {t('common.retry')}
          </Button>
        </div>
      </div>
    )
  }

  const v = values
  const leftUp = status?.half[0].link === Link.UP
  const bleKnown = !!status && status.ble_mac.some((m) => m !== MAC_UNKNOWN) && leftUp
  const micAdvanced = [
    Setting.MIC_CANCEL_ON_KEY,
    Setting.MIC_LED_EFFECT,
    Setting.MIC_LED_COLOR_A,
    Setting.MIC_LED_COLOR_B,
    Setting.MIC_LED_RAINBOW_MS,
    Setting.MIC_LED_BLINK_MS,
  ].every((id) => v?.[id] !== undefined)

  return (
    <div data-testid="settings-page">
      <PageHeader
        title={t('settings.title')}
        description={t('settings.description')}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => setConfirmReset(true)}
            disabled={!v}
            data-testid="reset-settings"
          >
            <RotateCcw />
            {t('settings.resetAll')}
          </Button>
        }
      />

      {!v ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-10">
          <SettingsSection
            icon={<Timer />}
            title={t('settings.keys.title')}
            description={t('settings.keys.description')}
          >
            <SettingRow title={t('settings.keys.short')} description={t('settings.keys.shortHint')}>
              <ValueSlider
                id={Setting.HOLD_SHORT_MS}
                value={v[Setting.HOLD_SHORT_MS]}
                step={100}
                format={seconds}
                testId="hold-short"
                onCommit={(x) => void set(Setting.HOLD_SHORT_MS, x)}
              />
            </SettingRow>
            <SettingRow title={t('settings.keys.long')} description={t('settings.keys.longHint')}>
              <ValueSlider
                id={Setting.HOLD_LONG_MS}
                value={v[Setting.HOLD_LONG_MS]}
                step={100}
                format={seconds}
                testId="hold-long"
                onCommit={(x) => void set(Setting.HOLD_LONG_MS, x)}
              />
            </SettingRow>
          </SettingsSection>

          <SettingsSection
            index={1}
            icon={<Mic />}
            title={t('settings.mic.title')}
            description={t('settings.mic.description')}
          >
            {(
              [
                [Setting.MIC_HOTKEY_BASE, 'base', 'bg-foreground/70'],
                [Setting.MIC_HOTKEY_FN, 'fn', 'bg-fn'],
                [Setting.MIC_HOTKEY_SYS, 'sys', 'bg-sys'],
              ] as const
            ).map(([id, key, dot]) => (
              <SettingRow
                key={id}
                title={
                  <span className="flex items-center gap-2">
                    <span className={cn('size-2 rounded-full', dot)} />
                    {t(`settings.mic.hotkey.${key}`)}
                  </span>
                }
                description={t(`settings.mic.hotkeyHint.${key}`)}
              >
                <HotkeyField
                  value={v[id]}
                  defaultValue={SETTING_BY_ID.get(id)!.def}
                  onChange={(x) => void set(id, x)}
                  testId={`hotkey-${key}`}
                />
              </SettingRow>
            ))}
            <SettingRow title={t('settings.mic.tail')} description={t('settings.mic.tailHint')}>
              <ValueSlider
                id={Setting.MIC_TAIL_MS}
                value={v[Setting.MIC_TAIL_MS]}
                step={10}
                format={millis}
                testId="mic-tail"
                onCommit={(x) => void set(Setting.MIC_TAIL_MS, x)}
              />
            </SettingRow>
            {!micAdvanced ? (
              <div
                className="bg-muted/60 text-muted-foreground flex items-start gap-2 rounded-xl px-4 py-3 text-sm"
                role="status"
                data-testid="mic-settings-upgrade"
              >
                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                {t('settings.mic.upgrade')}
              </div>
            ) : (
              <>
                <SettingRow title={t('settings.mic.exit.title')} description={t('settings.mic.exit.hint')}>
                  <Segmented
                    label={t('settings.mic.exit.title')}
                    value={v[Setting.MIC_CANCEL_ON_KEY]}
                    testId="mic-exit"
                    onChange={(x) => void set(Setting.MIC_CANCEL_ON_KEY, x)}
                    options={[
                      { value: 0, label: t('settings.mic.exit.mic') },
                      { value: 1, label: t('settings.mic.exit.any') },
                    ]}
                  />
                </SettingRow>
                <SettingRow title={t('settings.mic.light.title')} description={t('settings.mic.light.hint')}>
                  <div className="flex w-full flex-col items-start gap-4 sm:w-auto sm:items-end">
                    <Segmented
                      label={t('settings.mic.light.title')}
                      value={v[Setting.MIC_LED_EFFECT]}
                      testId="mic-effect"
                      onChange={(x) => void set(Setting.MIC_LED_EFFECT, x)}
                      options={[
                        { value: 0, label: t('settings.mic.light.solid') },
                        { value: 1, label: t('settings.mic.light.rainbow') },
                        { value: 2, label: t('settings.mic.light.blink') },
                      ]}
                    />
                    <MicLedPreview
                      effect={v[Setting.MIC_LED_EFFECT]}
                      colorA={v[Setting.MIC_LED_COLOR_A]}
                      colorB={v[Setting.MIC_LED_COLOR_B]}
                      rainbowMs={v[Setting.MIC_LED_RAINBOW_MS]}
                      blinkMs={v[Setting.MIC_LED_BLINK_MS]}
                      label={t('settings.mic.light.preview')}
                    />
                  </div>
                </SettingRow>
                {v[Setting.MIC_LED_EFFECT] !== 1 && (
                  <SettingRow
                    title={
                      v[Setting.MIC_LED_EFFECT] === 2
                        ? t('settings.mic.light.colorA')
                        : t('settings.mic.light.color')
                    }
                  >
                    <ColorField
                      label={t('settings.mic.light.colorA')}
                      value={v[Setting.MIC_LED_COLOR_A]}
                      testId="mic-color-a"
                      onCommit={(x) => void set(Setting.MIC_LED_COLOR_A, x)}
                    />
                  </SettingRow>
                )}
                {v[Setting.MIC_LED_EFFECT] === 1 && (
                  <SettingRow
                    title={t('settings.mic.light.rainbowSpeed')}
                    description={t('settings.mic.light.rainbowHint')}
                  >
                    <ValueSlider
                      id={Setting.MIC_LED_RAINBOW_MS}
                      value={v[Setting.MIC_LED_RAINBOW_MS]}
                      step={500}
                      format={seconds}
                      testId="mic-rainbow"
                      onCommit={(x) => void set(Setting.MIC_LED_RAINBOW_MS, x)}
                    />
                  </SettingRow>
                )}
                {v[Setting.MIC_LED_EFFECT] === 2 && (
                  <>
                    <SettingRow title={t('settings.mic.light.colorB')}>
                      <ColorField
                        label={t('settings.mic.light.colorB')}
                        value={v[Setting.MIC_LED_COLOR_B]}
                        testId="mic-color-b"
                        onCommit={(x) => void set(Setting.MIC_LED_COLOR_B, x)}
                      />
                    </SettingRow>
                    <SettingRow
                      title={t('settings.mic.light.blinkTime')}
                      description={t('settings.mic.light.blinkHint')}
                    >
                      <ValueSlider
                        id={Setting.MIC_LED_BLINK_MS}
                        value={v[Setting.MIC_LED_BLINK_MS]}
                        step={100}
                        format={millis}
                        testId="mic-blink"
                        onCommit={(x) => void set(Setting.MIC_LED_BLINK_MS, x)}
                      />
                    </SettingRow>
                  </>
                )}
              </>
            )}
          </SettingsSection>

          <SettingsSection
            index={2}
            icon={<Apple />}
            title={t('settings.mac.title')}
            description={t('settings.mac.description')}
          >
            {/* old ESB dongle only: now 2.4G and USB follow the Bluetooth profile */}
            {status?.via === null && (
              <SettingRow title={t('settings.mac.dongle')} description={t('settings.mac.dongleHint')}>
                <Switch
                  checked={status?.mac === MacState.MAC}
                  onCheckedChange={(on) => void setMac(0, on ? MacState.MAC : MacState.AUTO)}
                  aria-label={t('settings.mac.dongle')}
                  data-testid="mac-dongle"
                />
              </SettingRow>
            )}
            {!!status?.nslots && (
              <p className="text-muted-foreground px-5 py-3 text-sm" data-testid="mac-slots-hint">
                {t('settings.mac.slotsHint')}
              </p>
            )}
            {[0, 1, 2].map((p) => (
              <SettingRow
                key={p}
                title={t('settings.mac.profile', { n: p + 1 })}
                description={
                  p === 0
                    ? bleKnown
                      ? t('settings.mac.profileHint')
                      : t('settings.mac.profileOffline')
                    : undefined
                }
                testId={`mac-ble-${p + 1}`}
              >
                <Segmented
                  label={t('settings.mac.profile', { n: p + 1 })}
                  value={bleKnown ? status!.ble_mac[p] : null}
                  disabled={!bleKnown}
                  onChange={(x) => void setMac(p + 1, x)}
                  options={[
                    { value: MacState.AUTO, label: t('settings.mac.auto') },
                    { value: MacState.MAC, label: 'Mac' },
                    { value: MacState.PC, label: 'PC' },
                  ]}
                />
              </SettingRow>
            ))}
          </SettingsSection>

          <SettingsSection
            index={3}
            icon={<Moon />}
            title={t('settings.power.title')}
            description={t('settings.power.description')}
          >
            <SettingRow title={t('settings.power.sleep')} description={t('settings.power.sleepHint')}>
              <SleepSelect value={v[Setting.SLEEP_MIN]} onChange={(x) => void set(Setting.SLEEP_MIN, x)} />
            </SettingRow>
            <SettingRow title={t('settings.power.led')} description={t('settings.power.ledHint')}>
              <ValueSlider
                id={Setting.LED_MAX_PCT}
                value={v[Setting.LED_MAX_PCT]}
                step={1}
                format={(x) => `${x} %`}
                testId="led"
                onCommit={(x) => void set(Setting.LED_MAX_PCT, x)}
              >
                {(x) => <LedPreview pct={x} />}
              </ValueSlider>
            </SettingRow>
          </SettingsSection>

          <p className="text-muted-foreground flex items-start gap-2 text-sm">
            <Keyboard className="mt-0.5 size-4 shrink-0" />
            {t('settings.footer')}
          </p>
        </div>
      )}

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t('settings.resetTitle')}
        description={t('settings.resetBody')}
        confirm={t('settings.resetAll')}
        destructive
        onConfirm={() => void reset().then(() => toast.success(t('settings.resetDone')))}
      />
    </div>
  )
}

function SleepSelect({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const { t } = useTranslation()
  const opts = SLEEP_OPTIONS.includes(value)
    ? SLEEP_OPTIONS
    : [...SLEEP_OPTIONS.slice(0, -1), value, 0].sort((a, b) => (a || 1e9) - (b || 1e9))
  const label = (m: number) => (m === 0 ? t('settings.power.never') : t('settings.minutes', { count: m }))
  const items = opts.map((m) => ({ value: String(m), label: label(m) }))
  return (
    <Select items={items} value={String(value)} onValueChange={(x) => x !== null && onChange(Number(x))}>
      <SelectTrigger className="w-40" data-testid="sleep" aria-label={t('settings.power.sleep')}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opts.map((m) => (
          <SelectItem key={m} value={String(m)}>
            {label(m)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** A dot that glows like the board LED at this cap. */
function LedPreview({ pct }: { pct: number }) {
  const a = Math.min(1, 0.2 + pct / 50)
  return (
    <span className="relative flex size-5 items-center justify-center" aria-hidden="true">
      <span className="absolute size-5 rounded-full bg-[#2D6BD6] blur-md" style={{ opacity: a * 0.8 }} />
      <span className="relative size-2.5 rounded-full bg-[#2D6BD6]" style={{ opacity: 0.35 + a * 0.65 }} />
    </span>
  )
}
