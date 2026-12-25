import { useReducedMotion } from 'framer-motion'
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
import { KEYS, KEY_BY_POS, MIC_POS, halfOutline } from '@/data/layout'
import { DeviceError } from '@/device/client'
import { useDeviceState, useDeviceStore } from '@/device/context'
import { useSettings } from '@/device/use-settings'
import { Link, MAC_UNKNOWN, MacState, Setting } from '@/protocol/constants'
import { DEFAULT_SETTINGS, SETTING_BY_ID, type SettingValues } from '@/protocol/settings'
import { micEffectRgb, hexToLedColor, ledHue, hueToLedColor, rgb565ToHex, rgbToHex } from '@/lib/color'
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
  const { t } = useTranslation()
  const [draft, setDraft] = useState<string | null>(null)
  const [drag, setDrag] = useState<number | null>(null)
  const hex = rgb565ToHex(value)
  const normalized = hexToLedColor(hex)
  const hue = drag ?? ledHue(value)
  const display = drag === null ? hex : rgb565ToHex(hueToLedColor(hue))
  const white = t('settings.mic.light.white')
  return (
    <div className="flex w-full flex-col gap-1 sm:w-80" data-testid={testId}>
      <div className="flex items-center gap-3">
        <Slider
          min={0}
          max={357}
          step={3}
          value={[hue]}
          aria-label={label}
          className="flex-1 py-3 [&_[data-slot=slider-track]]:h-2 [&_[data-slot=slider-track]]:bg-[linear-gradient(to_right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)] [&_[data-slot=slider-range]]:hidden [&_[data-slot=slider-thumb]]:size-4"
          onValueChange={(x) => setDrag(Array.isArray(x) ? x[0] : x)}
          onValueCommitted={(x) => {
            setDrag(null)
            setDraft(null)
            onCommit(hueToLedColor(Array.isArray(x) ? x[0] : x))
          }}
        />
        <button
          type="button"
          title={white}
          aria-label={label + ' · ' + white}
          aria-pressed={value === 0xffff}
          className="grid size-7 place-items-center rounded-full aria-pressed:ring-1 aria-pressed:ring-foreground"
          onClick={() => {
            setDraft(null)
            onCommit(0xffff)
          }}
        >
          <span className="size-4 rounded-full border border-neutral-300 bg-white" />
        </button>
        <label className="border-input bg-background flex h-9 items-center gap-2 rounded-md border px-2 focus-within:ring-1">
          <span
            className="size-3 rounded-full ring-1 ring-foreground/15"
            style={{ backgroundColor: display }}
          />
          <input
            value={draft ?? display}
            aria-label={label + ' HEX'}
            spellCheck={false}
            maxLength={7}
            className="w-[7ch] bg-transparent font-mono text-sm uppercase outline-none"
            aria-invalid={draft !== null && draft.length === 7}
            onChange={(e) => {
              const text = e.currentTarget.value
              const c = hexToLedColor(text)
              setDraft(c === null ? text : null)
              if (c !== null) onCommit(c)
            }}
            onBlur={() => setDraft(null)}
          />
        </label>
      </div>
      {normalized !== null && normalized !== value && (
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground flex items-center gap-2 self-end text-xs underline underline-offset-4"
          onClick={() => onCommit(normalized)}
        >
          <span className="size-2.5 rounded-full" style={{ backgroundColor: rgb565ToHex(normalized) }} />
          {t('settings.mic.light.normalize')}
        </button>
      )}
    </div>
  )
}

function EffectLabel({ mode, children }: { mode: number; children: ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center gap-1.5 align-middle">
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 shrink-0" fill="currentColor">
        {mode === 0 && <circle cx="8" cy="8" r="5" />}
        {mode === 1 &&
          ['#e75b59', '#ed9c32', '#8cba42', '#26b7ad', '#5083ed', '#ac65d7'].map((color, i) => (
            <circle
              key={color}
              cx="8"
              cy="8"
              r="5"
              fill="none"
              stroke={color}
              strokeWidth="2.5"
              pathLength="6"
              strokeDasharray="1.03 4.97"
              transform={`rotate(${i * 60 - 90} 8 8)`}
            />
          ))}
        {mode === 2 && (
          <>
            <path d="M7 2.5a5.5 5.5 0 0 0 0 11Z" />
            <path opacity=".5" d="M9 2.5a5.5 5.5 0 0 1 0 11Z" />
          </>
        )}
      </svg>
      {children}
    </span>
  )
}

// Both lights mirror the right microphone key. Layout coordinates are in mm.
const previewCap = 15
const micKey = KEY_BY_POS.get(MIC_POS)!
const innerOffset = micKey.x - halfOutline('R', 4).x0
const pinBottom = micKey.y - previewCap / 2 - 5

// Keep the switch layout static while only the two indicator colours change.
const previewHalves = (['L', 'R'] as const).map((hand) => {
  const b = halfOutline(hand, 4)
  const inset = (innerOffset * 100) / (b.x1 - b.x0)
  return (
    <div key={hand} className="relative min-w-0 flex-1">
      <svg
        aria-hidden="true"
        className="block w-full"
        viewBox={`${b.x0} ${b.y0} ${b.x1 - b.x0} ${b.y1 - b.y0}`}
      >
        <rect
          x={b.x0 + 1}
          y={b.y0 + 1}
          width={b.x1 - b.x0 - 2}
          height={b.y1 - b.y0 - 2}
          rx="8"
          className="fill-muted/60 stroke-foreground/15"
        />
        {KEYS.filter((k) => k.hand === hand).map((k) => (
          <rect
            key={k.pos}
            x={k.x - previewCap / 2}
            y={k.y - previewCap / 2}
            width={previewCap}
            height={previewCap}
            rx="3"
            className="fill-background stroke-foreground/15"
          />
        ))}
      </svg>
      <span
        data-led={hand}
        className="absolute size-1 -translate-x-1/2 rounded-full bg-neutral-800 outline outline-1 outline-foreground/20"
        style={{
          left: `${hand === 'L' ? 100 - inset : inset}%`,
          bottom: `${((b.y1 - pinBottom) * 100) / (b.y1 - b.y0)}%`,
        }}
      >
        <i
          className="block size-full rounded-full"
          style={{ backgroundColor: 'var(--pin-color)', opacity: 'var(--pin-level)' }}
        />
      </span>
    </div>
  )
})

function pinLevel(pct: number) {
  // A four-pixel indicator still needs visible colour at the default 12% cap.
  return pct <= 0 ? 0 : 0.4 + 0.6 * Math.sqrt(Math.min(100, pct) / 100)
}

// One colour and one clock for the keyboard and brightness slider.
function LedPreviewScope({ values, children }: { values: SettingValues; children: ReactNode }) {
  const still = useReducedMotion()
  const effect = values[Setting.MIC_LED_EFFECT] ?? 0
  const blinkMs = values[Setting.MIC_LED_BLINK_MS] ?? DEFAULT_SETTINGS[Setting.MIC_LED_BLINK_MS]
  const [frame, setFrame] = useState({ effect, blinkMs, time: 0 })
  const now = frame.effect === effect && frame.blinkMs === blinkMs ? frame.time : 0
  useEffect(() => {
    if (effect === 0 || still) return
    const start = performance.now()
    let step = 0
    const timer = window.setInterval(
      () => {
        setFrame({ effect, blinkMs, time: effect === 2 ? ++step * blinkMs : performance.now() - start })
      },
      effect === 2 ? blinkMs : 50,
    )
    return () => window.clearInterval(timer)
  }, [effect, still, blinkMs])
  const color = rgbToHex(
    micEffectRgb(
      effect,
      values[Setting.MIC_LED_COLOR_A] ?? DEFAULT_SETTINGS[Setting.MIC_LED_COLOR_A],
      values[Setting.MIC_LED_COLOR_B],
      values[Setting.MIC_LED_RAINBOW_MS],
      blinkMs,
      still ? 0 : now,
    ),
  )
  return (
    <div
      className="space-y-10"
      style={
        { '--pin-color': color, '--pin-level': pinLevel(values[Setting.LED_MAX_PCT]) } as React.CSSProperties
      }
    >
      {children}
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
        <LedPreviewScope values={v}>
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
                  <div className="flex w-full flex-col items-center gap-3 sm:w-80">
                    <Segmented
                      label={t('settings.mic.light.title')}
                      value={v[Setting.MIC_LED_EFFECT]}
                      testId="mic-effect"
                      className="grid w-full grid-cols-3 text-[13px] [&_button]:px-1 [&_button]:py-2"
                      onChange={(x) => void set(Setting.MIC_LED_EFFECT, x)}
                      options={[
                        {
                          value: 0,
                          label: <EffectLabel mode={0}>{t('settings.mic.light.solid')}</EffectLabel>,
                        },
                        {
                          value: 1,
                          label: <EffectLabel mode={1}>{t('settings.mic.light.rainbow')}</EffectLabel>,
                        },
                        {
                          value: 2,
                          label: <EffectLabel mode={2}>{t('settings.mic.light.blink')}</EffectLabel>,
                        },
                      ]}
                    />
                    <div
                      className="flex w-44 max-w-full gap-2"
                      role="img"
                      aria-label={t('settings.mic.light.preview')}
                      data-testid="mic-led-preview"
                    >
                      {previewHalves}
                    </div>
                  </div>
                </SettingRow>
                {v[Setting.MIC_LED_EFFECT] !== 1 && (
                  <SettingRow
                    description={t('settings.mic.light.colorHint')}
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
        </LedPreviewScope>
      )}

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t('settings.resetTitle')}
        description={t('settings.resetBody')}
        confirm={t('settings.resetAll')}
        destructive
        onConfirm={() =>
          void reset().then((ok) => {
            if (ok) toast.success(t('settings.resetDone'))
          })
        }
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

function LedPreview({ pct }: { pct: number }) {
  return (
    <span className="grid size-5 place-items-center" aria-hidden="true">
      <span className="size-2 rounded-full bg-neutral-800 outline outline-1 outline-foreground/20">
        <i
          data-testid="brightness-pin"
          className="block size-full rounded-full"
          style={{ backgroundColor: 'var(--pin-color)', opacity: pinLevel(pct) }}
        />
      </span>
    </span>
  )
}
