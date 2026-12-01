import { Bluetooth, CircleSlash, Link2, Radio, Usb } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { PairDialog } from '@/components/device/pair-dialog'
import { PageHeader } from '@/components/page-header'
import { Segmented } from '@/components/segmented'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { DeviceError } from '@/device/client'
import { useDeviceState } from '@/device/context'
import { useSlots } from '@/device/use-slots'
import type { Slot } from '@/protocol/codec'
import { Channel, Link, MacState, SlotFlag, SlotType } from '@/protocol/constants'
import { cn } from '@/lib/utils'

/** The default key of each slot on #2 (lib/default_keymap). */
const SLOT_KEYS = ['1', '2', '3', '4', '6', '7', '8', '9', '0', '`']

const TYPE_ICON = {
  [SlotType.EMPTY]: CircleSlash,
  [SlotType.BT]: Bluetooth,
  [SlotType.DONGLE]: Radio,
} as const

export function SlotsPage() {
  const { t } = useTranslation()
  const { status } = useDeviceState()
  const { state, reload, setType, setMac } = useSlots()
  const [ask, setAsk] = useState<{ slot: number; type: number } | null>(null)
  const [pairSlot, setPairSlot] = useState<number | null>(null)

  const fail = useCallback(
    (e: unknown) => {
      const st = e instanceof DeviceError ? e.status : 'UNKNOWN'
      toast.error(t(`errors.${st}`, { defaultValue: t('errors.generic') }))
    },
    [t],
  )

  const change = (slot: number, cur: Slot, type: number) => {
    if (cur.type === type) return
    // a Bluetooth host or a dongle gets forgotten: ask first
    if (cur.type !== SlotType.EMPTY) setAsk({ slot, type })
    else void setType(slot, type).catch(fail)
  }

  const header = <PageHeader title={t('slots.title')} description={t('slots.description')} />

  if (state.kind === 'unsupported' || state.kind === 'error') {
    return (
      <div data-testid="slots-page">
        {header}
        <div className="bg-card ring-foreground/10 rounded-2xl p-8 text-center ring-1" role="alert">
          <p className="text-muted-foreground mb-4 text-sm" data-testid="slots-message">
            {state.kind === 'unsupported'
              ? t('slots.unsupported')
              : t(`errors.${state.error.status}`, { defaultValue: t('errors.generic') })}
          </p>
          {state.kind === 'error' && (
            <Button variant="outline" onClick={() => void reload()}>
              {t('common.retry')}
            </Button>
          )}
        </div>
      </div>
    )
  }

  if (state.kind === 'loading') {
    return (
      <div data-testid="slots-page">
        {header}
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    )
  }

  const m = state.slots
  const dongles = m.slots.filter((s) => s.type === SlotType.DONGLE).length
  const wired = status?.channel === Channel.WIRED

  return (
    <div data-testid="slots-page">
      {header}
      {wired && (
        <p className="text-muted-foreground mb-4 flex items-center gap-2 text-sm" data-testid="slots-wired">
          <Usb className="size-4" />
          {t('slots.wired')}
        </p>
      )}
      <div className="bg-card ring-foreground/10 divide-border/70 divide-y rounded-2xl ring-1">
        {m.slots.map((s, i) => {
          const Icon = TYPE_ICON[s.type as keyof typeof TYPE_ICON] ?? CircleSlash
          const canBt = (m.bt_mask & (1 << i)) !== 0
          const canDongle = m.max_dongles > 0 && (s.type === SlotType.DONGLE || dongles < m.max_dongles)
          const items = [
            { value: String(SlotType.BT), label: t('slots.type.bt'), disabled: !canBt },
            { value: String(SlotType.DONGLE), label: t('slots.type.dongle'), disabled: !canDongle },
            { value: String(SlotType.EMPTY), label: t('slots.type.empty'), disabled: false },
          ]
          const active = i === m.cur
          return (
            <div
              key={i}
              className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-6"
              data-testid={`slot-${i + 1}`}
              data-active={active || undefined}
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                    active ? 'border-foreground bg-foreground text-background' : 'text-muted-foreground',
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 font-medium">
                    {t('slots.slot', { n: i + 1 })}
                    {active && (
                      <span className="bg-ok/15 text-ok rounded px-1.5 py-0.5 text-[11px] font-medium">
                        {t('slots.current')}
                      </span>
                    )}
                  </div>
                  <div className="text-muted-foreground text-xs">
                    <kbd className="font-mono">#2 + {SLOT_KEYS[i]}</kbd>
                    {s.type !== SlotType.EMPTY && (
                      <>
                        {' · '}
                        <span data-testid={`slot-${i + 1}-link`}>
                          <span
                            className={cn(
                              'mr-1 inline-block size-1.5 rounded-full align-middle',
                              s.link === Link.UP
                                ? 'bg-ok'
                                : s.link === Link.OFFLINE
                                  ? 'bg-warn'
                                  : 'bg-muted-foreground/40',
                            )}
                          />
                          {t(`slots.link.${s.link}`, { defaultValue: '–' })}
                        </span>
                      </>
                    )}
                    {s.type === SlotType.DONGLE && (
                      <>
                        {' · '}
                        {(s.flags & SlotFlag.BOUND) !== 0 ? t('slots.bound') : t('slots.factory')}
                      </>
                    )}
                  </div>
                </div>
              </div>
              {s.type === SlotType.DONGLE && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPairSlot(i)}
                  data-testid={`slot-${i + 1}-pair`}
                >
                  <Link2 />
                  {(s.flags & SlotFlag.BOUND) !== 0 ? t('slots.pair.again') : t('slots.pair.button')}
                </Button>
              )}
              {s.type === SlotType.BT && (
                <Segmented
                  label={t('slots.mac', { n: i + 1 })}
                  value={s.mac <= MacState.PC ? s.mac : null}
                  onChange={(x) => void setMac(i, x).catch(fail)}
                  options={[
                    { value: MacState.AUTO, label: t('settings.mac.auto') },
                    { value: MacState.MAC, label: 'Mac' },
                    { value: MacState.PC, label: 'PC' },
                  ]}
                />
              )}
              <Select
                items={items.map(({ value, label }) => ({ value, label }))}
                value={String(s.type)}
                onValueChange={(x) => x !== null && change(i, s, Number(x))}
              >
                <SelectTrigger
                  className="w-40"
                  data-testid={`slot-${i + 1}-type`}
                  aria-label={t('slots.typeOf', { n: i + 1 })}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {items.map((o) => (
                    <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )
        })}
      </div>
      <p className="text-muted-foreground mt-4 text-sm leading-relaxed" data-testid="slots-hint">
        {t('slots.hint', { max: m.max_dongles })}
      </p>

      <PairDialog slot={pairSlot} onClose={() => setPairSlot(null)} onDone={() => void reload()} />

      <ConfirmDialog
        open={ask !== null}
        onOpenChange={(o) => !o && setAsk(null)}
        title={t('slots.changeTitle', { n: (ask?.slot ?? 0) + 1 })}
        description={t('slots.changeBody')}
        confirm={t('slots.change')}
        destructive
        onConfirm={() => {
          if (ask) void setType(ask.slot, ask.type).catch(fail)
          setAsk(null)
        }}
      />
    </div>
  )
}
