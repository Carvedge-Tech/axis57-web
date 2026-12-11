import { animate, motion, useReducedMotion } from 'framer-motion'
import { BatteryCharging, Cpu, EllipsisVertical, Lightbulb, LogOut, Plug, RefreshCw } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { BatteryRing } from '@/components/device/battery-ring'
import { HalfArt } from '@/components/device/half-art'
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
import { useSlots } from '@/device/use-slots'
import type { HalfStatus, Info } from '@/protocol/codec'
import {
  BATTERY_UNKNOWN,
  Channel,
  Link,
  MacState,
  PowerFlag,
  StatusFlag,
  SlotType,
  Sync,
  Target,
  Via,
} from '@/protocol/constants'
import { hardwareName } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useLiveKeys } from '@/keys/use-live-keys'
import { EASE, FLY_S, justConnected } from '@/lib/motion'
import { DongleArt } from '@/components/device/dongle-art'
import { flyFrom, peekHalf } from '@/components/device/fly'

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

function HalfCard({
  index,
  h,
  info,
  down,
}: {
  index: 0 | 1
  h: HalfStatus
  info: Info | null
  down: ReadonlySet<number>
}) {
  const { t } = useTranslation()
  const { identify } = useActions()
  const [flash, setFlash] = useState(0)
  const still = useReducedMotion()
  const hand = index === 0 ? 'L' : 'R'
  const { connectedAt } = useDeviceState()
  // greet only right after connecting, not when coming back from another page
  const [greet] = useState(() => justConnected(connectedAt))
  const [spot] = useState(() => (greet && !still ? peekHalf(hand, connectedAt) : null))
  const art = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = art.current
    if (!spot || !el) return
    const r = el.getBoundingClientRect()
    const from = flyFrom(spot, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, width: el.offsetWidth })
    const a = animate(
      el,
      { x: [from.x, 0], y: [from.y, 0], scale: [from.scale, 1], rotate: [from.rotate, 0] },
      { duration: FLY_S, ease: EASE },
    )
    return () => {
      a.stop()
      el.style.transform = '' // measured again from the card's own place (StrictMode runs this twice)
    }
  }, [spot])
  const target = index + 1
  const up = h.link === Link.UP
  const pct = up && h.battery !== BATTERY_UNKNOWN ? h.battery : null
  const pk = powerKey(h)
  const sk = syncKey(h, info)

  return (
    <motion.section
      // a flying half needs its card in place: no rise, a quick fade
      initial={spot ? { opacity: 0.4 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: spot ? 0.25 : 0.45, ease: EASE, delay: spot ? 0 : index * 0.06 }}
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
          {/* right after connecting the half flies in from the connect page */}
          <div ref={art} className="relative z-10 max-w-44">
            <HalfArt hand={hand} active={up} flash={flash} down={down} greet={greet} />
          </div>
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

/**
 * One 2.4G dongle. @p slot: its wireless slot (null: firmware without slots, the
 * one dongle). Version, model and bootloader come from GET_INFO target 0, which
 * only the dongle this page is plugged into answers: @p here.
 */
function DongleCard({
  slot,
  link,
  current,
  here,
  info,
  index,
}: {
  slot: number | null
  link: number | null
  current: boolean
  here: boolean
  info: Info | null
  index: number
}) {
  const { t } = useTranslation()
  const { status, connectedAt } = useDeviceState()
  // greet only right after connecting through this dongle
  const [greet] = useState(() => here && justConnected(connectedAt))
  const flags = status?.flags ?? 0
  const esb = status?.via == null // old ESB dongle: no BLE topology
  const shown = here && info?.present
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: 0.12 + index * 0.05 }}
      className="bg-card ring-foreground/10 flex flex-col rounded-2xl p-5 ring-1"
      data-testid={slot === null ? 'dongle-card' : `dongle-card-${slot}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-heading text-base font-semibold">
            {slot === null ? t('overview.target.0') : t('overview.dongleSlot', { n: slot + 1 })}
          </h2>
          <p className="text-muted-foreground mt-1 text-xs">{shown ? hardwareName(info.hw) : ''}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            {link !== null && <LinkBadge link={link} />}
            {current && (
              <Badge variant="secondary" data-testid={`dongle-current-${slot ?? 0}`}>
                {t('overview.currentChannel')}
              </Badge>
            )}
          </div>
        </div>
        {here && <BoardMenu target={Target.DONGLE} />}
      </div>
      <div className="my-4 flex justify-center">
        {/* link null: firmware without slots, the one dongle the page runs through */}
        <DongleArt active={link === Link.UP || link === null} greet={greet} className="h-16 w-auto" />
      </div>
      {(here || esb) && (
        <div className="divide-border/70 divide-y border-t">
          {here && (
            <Row label={t('overview.firmware')}>
              <span className="tabular-nums" data-testid="dongle-version">
                {(info?.present && info.version) || '–'}
              </span>
            </Row>
          )}
          {esb && (
            <>
              <Row label={t('overview.host')}>
                {flags & StatusFlag.HOST_UP ? t('overview.hostUp') : t('overview.hostDown')}
              </Row>
              <Row label={t('overview.macMode')}>
                {status?.mac === MacState.MAC ? t('common.on') : t('common.off')}
              </Row>
            </>
          )}
        </div>
      )}
    </motion.section>
  )
}

interface DongleView {
  slot: number | null
  link: number | null
  current: boolean
  here: boolean
}

/**
 * The dongles to show: the left half's dongle slots that are connected, in slot
 * order. Firmware without slots: its one dongle, if it is connected or this page
 * runs through it.
 */
function useDongles(): DongleView[] {
  const { status } = useDeviceState()
  const { state } = useSlots()
  if (!status) return []
  const viaDongle = status.via === Via.DONGLE
  if (status.via === null) return [{ slot: null, link: null, current: true, here: true }] // ESB dongle
  if (state.kind === 'ok') {
    const cur = status.slot ?? state.slots.cur
    return state.slots.slots.flatMap((s, i) =>
      s.type === SlotType.DONGLE && s.link === Link.UP
        ? [{ slot: i, link: s.link, current: i === cur, here: viaDongle && i === cur }]
        : [],
    )
  }
  if (state.kind === 'unsupported' && (status.dongle === Link.UP || viaDongle))
    return [{ slot: null, link: status.dongle, current: status.channel === Channel.DONGLE, here: viaDongle }]
  return [] // loading / error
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
      <span className="flex items-center gap-2" data-testid="mac-mode">
        <span className="text-muted-foreground">{t('overview.macModeShort')}</span>
        <span className="font-medium">{status.mac === MacState.MAC ? t('common.on') : t('common.off')}</span>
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
  const dongles = useDongles()
  // the keys held on the keyboard light up in the pictures
  const { down } = useLiveKeys()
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
      <div
        className={cn(
          'grid items-start gap-4',
          dongles.length ? 'md:grid-cols-[1fr_1fr_minmax(200px,0.7fr)]' : 'md:grid-cols-2',
        )}
      >
        <HalfCard index={0} h={status.half[0]} info={info[Target.LEFT]} down={down} />
        <HalfCard index={1} h={status.half[1]} info={info[Target.RIGHT]} down={down} />
        {dongles.length > 0 && (
          <div className="flex flex-col gap-4" data-testid="dongles">
            {dongles.map((d, i) => (
              <DongleCard key={d.slot ?? 'one'} {...d} index={i} info={info[Target.DONGLE]} />
            ))}
          </div>
        )}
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
