import { motion } from 'framer-motion'
import { BatteryCharging, Cpu, EllipsisVertical, Lightbulb, LogOut, Plug, RefreshCw, Usb } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { BatteryRing } from '@/components/device/battery-ring'
import { HalfArt } from '@/components/device/half-art'
import { SignalBars } from '@/components/device/signal-bars'
import { PageHeader } from '@/components/page-header'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DeviceError } from '@/device/client'
import { useDeviceState, useDeviceStore } from '@/device/context'
import type { HalfStatus, Info } from '@/protocol/codec'
import {
  BATTERY_UNKNOWN,
  Channel,
  Link,
  MacState,
  PowerFlag,
  StatusFlag,
  Sync,
  Target,
  Via,
} from '@/protocol/constants'
import { hardwareName } from '@/lib/format'
import { cn } from '@/lib/utils'

const EASE = [0.22, 1, 0.36, 1] as const

function useActions() {
  const store = useDeviceStore()
  const { t } = useTranslation()
  const fail = (e: unknown) => {
    const status = e instanceof DeviceError ? e.status : 'UNKNOWN'
    toast.error(t(`errors.${status}`, { defaultValue: t('errors.generic') }))
  }
  return {
    identify: (target: number) => store.device.request('IDENTIFY', { target }).catch(fail),
    bootloader: (target: number) =>
      store.device
        .request('BOOTLOADER', { target })
        .then(() => toast.success(t('overview.bootloaderSent')))
        .catch(fail),
  }
}

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2 text-right font-medium">{children}</span>
    </div>
  )
}

function LinkBadge({ link }: { link: number }) {
  const { t } = useTranslation()
  const key = link === Link.UP ? 'up' : link === Link.OFFLINE ? 'offline' : 'unpaired'
  return (
    <Badge
      variant="outline"
      className={cn('gap-1.5 font-medium', link === Link.UP ? 'text-foreground' : 'text-muted-foreground')}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          link === Link.UP ? 'bg-ok' : link === Link.OFFLINE ? 'bg-warn' : 'bg-muted-foreground/40',
        )}
      />
      {t(`overview.link.${key}`)}
    </Badge>
  )
}

function powerKey(h: HalfStatus): string {
  if (h.link !== Link.UP || h.battery === BATTERY_UNKNOWN) return 'unknown'
  if (h.power & PowerFlag.CHARGING) return 'charging'
  if (h.power & PowerFlag.CHARGED) return 'charged'
  if (h.power & PowerFlag.USB) return 'usb'
  return 'battery'
}

function syncKey(h: HalfStatus, info: Info | null): string {
  if (!info || !info.present) return 'unknown'
  switch (h.sync) {
    case Sync.OK:
      return 'ok'
    case Sync.SENDING:
      return 'sending'
    case Sync.PENDING:
      return 'pending'
    default:
      return 'unknown'
  }
}

function BoardMenu({ target, disabled }: { target: number; disabled?: boolean }) {
  const { t } = useTranslation()
  const [confirm, setConfirm] = useState(false)
  const { bootloader } = useActions()
  const who = t(`overview.target.${target}`)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={t('overview.more')}
              disabled={disabled}
              data-testid={`more-${target}`}
            />
          }
        >
          <EllipsisVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuItem onClick={() => setConfirm(true)} data-testid={`bootloader-${target}`}>
            <Cpu />
            {t('overview.bootloader')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('overview.bootloaderTitle', { who })}
        description={t(target === Target.DONGLE ? 'overview.bootloaderDongle' : 'overview.bootloaderHalf')}
        confirm={t('overview.bootloaderConfirm')}
        onConfirm={() => void bootloader(target)}
      />
    </>
  )
}

function HalfCard({ index, h, info }: { index: 0 | 1; h: HalfStatus; info: Info | null }) {
  const { t } = useTranslation()
  const { identify } = useActions()
  const [flash, setFlash] = useState(0)
  const target = index + 1
  const up = h.link === Link.UP
  const pct = up && h.battery !== BATTERY_UNKNOWN ? h.battery : null
  const pk = powerKey(h)
  const sk = syncKey(h, info)

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: index * 0.06 }}
      className="bg-card ring-foreground/10 flex flex-col rounded-2xl p-5 ring-1"
      data-testid={`half-${index}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-semibold">{t(`overview.target.${target}`)}</h2>
          <div className="mt-1.5">
            <LinkBadge link={h.link} />
          </div>
        </div>
        <BoardMenu target={target} disabled={!up} />
      </div>

      <div className="my-5 flex items-center gap-5">
        <BatteryRing pct={pct} charging={pk === 'charging'} size={104} label={t('overview.battery')} />
        <div className="min-w-0 flex-1">
          <HalfArt hand={index === 0 ? 'L' : 'R'} active={up} flash={flash} className="max-w-44" />
          <p
            className="text-muted-foreground mt-2 flex items-center gap-1.5 text-xs"
            data-testid={`power-${index}`}
          >
            {pk === 'charging' && <BatteryCharging className="text-warn size-3.5" />}
            {t(`overview.power.${pk}`)}
          </p>
        </div>
      </div>

      <div className="divide-border/70 divide-y border-t">
        <Row label={t('overview.signal')}>
          {up && h.rssi !== 0 ? (
            <>
              <span className="text-muted-foreground text-xs tabular-nums">{h.rssi} dBm</span>
              <SignalBars rssi={h.rssi} />
            </>
          ) : (
            <span className="text-muted-foreground">–</span>
          )}
        </Row>
        <Row label={t('overview.firmware')}>
          {info?.present ? (
            <span className="tabular-nums">{info.version || '–'}</span>
          ) : (
            <span className="text-warn">{t('overview.updateNeeded')}</span>
          )}
        </Row>
        <Row label={t('overview.sync.label')}>
          <span className={cn(sk === 'ok' ? '' : 'text-muted-foreground')}>{t(`overview.sync.${sk}`)}</span>
        </Row>
      </div>

      <div className="mt-auto pt-4">
        <Button
          variant="outline"
          className="w-full"
          disabled={!up}
          data-testid={`identify-${target}`}
          onClick={() => {
            setFlash((f) => f + 1)
            void identify(target)
          }}
        >
          <Lightbulb />
          {t('overview.identify')}
        </Button>
      </div>
    </motion.section>
  )
}

function DongleCard({ info }: { info: Info | null }) {
  const { t } = useTranslation()
  const { status } = useDeviceState()
  const { identify } = useActions()
  const flags = status?.flags ?? 0
  const mac = status?.mac === MacState.MAC
  // BLE topology: the left half answers; only the dongle itself can identify / restart it
  const topo = status?.via != null
  const here = !topo || status?.via === Via.DONGLE
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: 0.03 }}
      className="bg-card ring-foreground/10 flex flex-col rounded-2xl p-5 ring-1"
      data-testid="dongle-card"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-semibold">{t('overview.target.0')}</h2>
          <p className="text-muted-foreground mt-1 text-xs">{info?.present ? hardwareName(info.hw) : ''}</p>
          {topo && status?.dongle != null && (
            <div className="mt-1.5">
              <LinkBadge link={status.dongle} />
            </div>
          )}
        </div>
        <BoardMenu target={Target.DONGLE} disabled={!here} />
      </div>
      <div className="my-6 flex justify-center">
        <div className="bg-foreground relative flex h-16 w-12 items-center justify-center rounded-xl shadow-sm">
          <div className="bg-muted-foreground/60 absolute -top-2 h-3 w-6 rounded-sm" />
          <Usb className="text-background size-5" />
          <span className="bg-fn absolute bottom-2 size-1.5 rounded-full" />
        </div>
      </div>
      <div className="divide-border/70 divide-y border-t">
        <Row label={t('overview.firmware')}>
          <span className="tabular-nums" data-testid="dongle-version">
            {(info?.present && info.version) || '–'}
          </span>
        </Row>
        {!topo && (
          <Row label={t('overview.host')}>
            {flags & StatusFlag.HOST_UP ? t('overview.hostUp') : t('overview.hostDown')}
          </Row>
        )}
        <Row label={t('overview.macMode')}>{mac ? t('common.on') : t('common.off')}</Row>
        {flags & StatusFlag.PAIRING ? (
          <Row label={t('overview.pairing')}>
            <span className="text-ok">{t('overview.pairingOpen')}</span>
          </Row>
        ) : null}
      </div>
      <div className="mt-auto pt-4">
        <Button
          variant="outline"
          className="w-full"
          disabled={!here}
          data-testid="identify-0"
          onClick={() => void identify(Target.DONGLE)}
        >
          <Lightbulb />
          {t('overview.identify')}
        </Button>
      </div>
    </motion.section>
  )
}

/** BLE topology: where the keyboard types and how this page reaches it. */
function ChannelBar() {
  const { t } = useTranslation()
  const { status } = useDeviceState()
  if (!status || status.via === null) return null
  const ch = status.channel
  // firmware with wireless slots: the slot number (slots 5-10 have no channel value)
  const slot = status.nslots && status.slot !== null && status.slot < status.nslots ? status.slot : null
  const chName =
    ch === Channel.WIRED
      ? t('overview.channelName.wired')
      : slot !== null
        ? ch === Channel.DONGLE
          ? t('overview.channelName.dongleSlot', { n: slot + 1 })
          : t('overview.channelName.bt', { n: slot + 1 })
        : ch === Channel.DONGLE
          ? t('overview.channelName.dongle')
          : ch !== null && ch <= Channel.BT3
            ? t('overview.channelName.bt', { n: ch + 1 })
            : '–'
  const up = (status.flags & StatusFlag.HOST_UP) !== 0
  return (
    <div
      className="bg-card ring-foreground/10 mb-4 flex flex-wrap items-center gap-x-8 gap-y-2 rounded-2xl px-5 py-3 text-sm ring-1"
      data-testid="channel-bar"
    >
      <span className="flex items-center gap-2">
        <span className="text-muted-foreground">{t('overview.channel')}</span>
        <span className="font-medium" data-testid="channel">
          {chName}
        </span>
        <span className={cn('size-1.5 rounded-full', up ? 'bg-ok' : 'bg-warn')} />
        <span className="text-muted-foreground text-xs">
          {up ? t('overview.hostUp') : t('overview.hostDown')}
        </span>
      </span>
      <span className="flex items-center gap-2">
        <span className="text-muted-foreground">{t('overview.via')}</span>
        <span className="font-medium" data-testid="via">
          {t(`overview.viaName.${status.via}`)}
        </span>
      </span>
    </div>
  )
}

export function OverviewPage() {
  const { t } = useTranslation()
  const store = useDeviceStore()
  const { status, info } = useDeviceState()
  if (!status) return null

  return (
    <div data-testid="overview">
      <PageHeader
        title={t('overview.title')}
        description={t('overview.description')}
        actions={
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void store.refreshStatus()}
              aria-label={t('common.refresh')}
            >
              <RefreshCw />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void store.disconnect()}
              data-testid="disconnect"
            >
              <LogOut />
              {t('connection.disconnect')}
            </Button>
          </>
        }
      />

      <ChannelBar />
      <div className="grid gap-4 md:grid-cols-[1fr_minmax(220px,0.8fr)_1fr]">
        <HalfCard index={0} h={status.half[0]} info={info[Target.LEFT]} />
        <DongleCard info={info[Target.DONGLE]} />
        <HalfCard index={1} h={status.half[1]} info={info[Target.RIGHT]} />
      </div>

      {status.half.some((h) => h.link !== Link.UP) && (
        <p className="text-muted-foreground mt-6 flex items-start gap-2 text-sm">
          <Plug className="mt-0.5 size-4 shrink-0" />
          {t('overview.offlineHint')}
        </p>
      )}
    </div>
  )
}
