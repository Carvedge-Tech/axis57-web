import { animate, motion, useReducedMotion } from 'framer-motion'
import { Cable, ChevronRight, Lightbulb, LogOut, Monitor, Plug, Radio, RefreshCw } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link as RouterLink } from 'react-router'
import { toast } from 'sonner'
import { BatteryRing } from '@/components/device/battery-ring'
import { HalfArt } from '@/components/device/half-art'
import { PageHeader } from '@/components/page-header'
import { Button, buttonVariants } from '@/components/ui/button'
import { DeviceError } from '@/device/client'
import { useDeviceState, useDeviceStore } from '@/device/context'
import { reportedVersion } from '@/device/store'
import { useSlots } from '@/device/use-slots'
import type { HalfStatus, Info } from '@/protocol/codec'
import {
  MAC_UNKNOWN,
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
import { channelLabel } from '@/lib/format'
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
  }
}

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2 text-right font-medium">{children}</span>
    </div>
  )
}

function LinkBadge({ link }: { link: number }) {
  const { t } = useTranslation()
  const key = link === Link.UP ? 'up' : link === Link.OFFLINE ? 'offline' : 'unpaired'
  return (
    <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
      <span
        className={cn(
          'size-1.5 rounded-full',
          link === Link.UP ? 'bg-ok' : link === Link.OFFLINE ? 'bg-warn' : 'bg-muted-foreground/40',
        )}
      />
      {t(`overview.link.${key}`)}
    </span>
  )
}

function powerKey(h: HalfStatus): string {
  if (h.link !== Link.UP) return 'unknown'
  if (h.power & PowerFlag.CHARGING) return 'charging'
  if (h.power & PowerFlag.CHARGED) return 'charged'
  if (h.power & PowerFlag.USB) return 'usb'
  return h.battery <= 100 ? 'battery' : 'unknown'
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
  const device = useDeviceState()
  const { connectedAt } = device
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
  const pct = up && h.battery <= 100 ? h.battery : null
  const version = reportedVersion(device, target)
  const pk = powerKey(h)
  const sk = syncKey(h, info)

  return (
    <motion.section
      // a flying half needs its card in place: no rise, a quick fade
      initial={spot ? { opacity: 0.4 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: spot ? 0.25 : 0.45, ease: EASE, delay: spot ? 0 : index * 0.06 }}
      className="bg-card flex min-w-0 flex-col rounded-xl border px-5 py-4"
      data-testid={`half-${index}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-[15px] font-semibold">{t(`overview.target.${target}`)}</h2>
        <LinkBadge link={h.link} />
      </div>
      <div className="flex min-h-48 items-center justify-evenly gap-4 py-5">
        <div ref={art} className="relative z-10 min-w-0 max-w-44 flex-1">
          <HalfArt hand={hand} active={up} flash={flash} down={down} greet={greet} />
        </div>
        <div className="flex max-w-[45%] flex-col items-center gap-2">
          <BatteryRing
            pct={pct}
            charging={pk === 'charging'}
            size={80}
            label={pct === null ? t('overview.power.unknown') : t('overview.battery') + ' ' + pct + '%'}
          />
          <p className="text-muted-foreground text-center text-xs" data-testid={`power-${index}`}>
            {t(`overview.power.${pk}`)}
          </p>
        </div>
      </div>

      <div className="divide-border/70 divide-y border-t">
        <Row label={t('overview.firmware')}>
          <span className={cn('tabular-nums', !version && 'text-muted-foreground')}>
            {version ?? t('firmware.notReported')}
          </span>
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
  index,
}: {
  slot: number | null
  link: number | null
  current: boolean
  here: boolean
  index: number
}) {
  const { t } = useTranslation()
  const device = useDeviceState()
  const { status, connectedAt } = device
  // greet only right after connecting through this dongle
  const [greet] = useState(() => here && justConnected(connectedAt))
  const flags = status?.flags ?? 0
  const esb = status?.via == null // old ESB dongle: no BLE topology
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: EASE, delay: 0.12 + index * 0.05 }}
      className="bg-card flex min-w-0 flex-col rounded-xl border px-5 py-4"
      data-testid={slot === null ? 'dongle-card' : `dongle-card-${slot}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-[15px] font-semibold">
          {slot === null ? t('overview.target.0') : t('overview.dongleSlot', { n: slot + 1 })}
        </h2>
        {link !== null && <LinkBadge link={link} />}
      </div>
      <div className="flex min-h-28 items-center justify-center min-[70rem]:min-h-48">
        <DongleArt
          active={link === Link.UP || link === null}
          greet={greet}
          className="h-20 w-auto drop-shadow-sm"
        />
      </div>
      <div className="divide-border/70 divide-y border-t">
        {here && (
          <Row label={t('overview.firmware')}>
            <span className="tabular-nums" data-testid="dongle-version">
              {reportedVersion(device, Target.DONGLE) ?? t('firmware.notReported')}
            </span>
          </Row>
        )}
        {!esb && (
          <Row label={t('overview.channel')}>
            <span data-testid={current ? `dongle-current-${slot ?? 0}` : undefined}>
              {current ? t('slots.current') : t('overview.standby')}
            </span>
          </Row>
        )}
        {esb && (
          <>
            <Row label={t('overview.host')}>
              {flags & StatusFlag.HOST_UP ? t('overview.hostUp') : t('overview.hostDown')}
            </Row>
            <Row label={t('overview.macMode')}>
              {status?.mac === MAC_UNKNOWN
                ? '–'
                : status?.mac === MacState.MAC
                  ? t('common.on')
                  : t('common.off')}
            </Row>
          </>
        )}
      </div>
      <div className="mt-auto pt-4">
        <RouterLink
          to={esb ? '/firmware' : '/slots'}
          className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
        >
          {t(esb ? 'nav.firmware' : 'nav.slots')}
          <ChevronRight />
        </RouterLink>
      </div>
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
  // The USB device can answer locally while the keyboard is asleep.
  if (viaDongle && status.half[0].link !== Link.UP)
    return [{ slot: null, link: null, current: false, here: true }]
  if (state.kind === 'ok') {
    const cur = status.slot ?? state.slots.cur
    return state.slots.slots.flatMap((s, i) =>
      s.type === SlotType.DONGLE && s.link === Link.UP
        ? [
            {
              slot: i,
              link: s.link,
              current: status.channel === Channel.DONGLE && i === cur,
              here: viaDongle && i === cur,
            },
          ]
        : [],
    )
  }
  if ((state.kind === 'unsupported' || state.kind === 'error') && (status.dongle === Link.UP || viaDongle))
    return [{ slot: null, link: status.dongle, current: status.channel === Channel.DONGLE, here: viaDongle }]
  return [] // loading / error
}

/** BLE topology: where the keyboard types and how this page reaches it. */
function ChannelBar() {
  const { t } = useTranslation()
  const { status } = useDeviceState()
  if (!status || status.via === null) return null
  const slot = status.nslots && status.slot !== null && status.slot < status.nslots ? status.slot : null
  const chName = channelLabel(t, status.channel, slot)
  const up = (status.flags & StatusFlag.HOST_UP) !== 0
  return (
    <div
      className="mb-5 grid gap-3 rounded-xl border bg-muted/30 px-5 py-4 text-[13px] lg:grid-cols-[1fr_0.75fr_1fr] lg:gap-0 lg:divide-x"
      data-testid="channel-bar"
    >
      <span className="flex flex-wrap items-center gap-2 lg:pr-4">
        <Radio className="text-muted-foreground size-4" />
        <span className="text-muted-foreground">{t('overview.channel')}</span>
        <span className="font-medium" data-testid="channel">
          {chName ?? '–'}
        </span>
        {chName && (
          <>
            <span className={cn('size-1.5 rounded-full', up ? 'bg-ok' : 'bg-warn')} />
            <span className="text-muted-foreground text-xs">
              {up ? t('overview.hostUp') : t('overview.hostDown')}
            </span>
          </>
        )}
      </span>
      <span className="flex flex-wrap items-center gap-2 lg:px-5" data-testid="mac-mode">
        <Monitor className="text-muted-foreground size-4" />
        <span className="text-muted-foreground">{t('overview.macModeShort')}</span>
        <span className="font-medium">
          {status.mac === MAC_UNKNOWN ? '–' : status.mac === MacState.MAC ? t('common.on') : t('common.off')}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-2 lg:pl-5">
        <Cable className="text-muted-foreground size-4" />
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
          'grid gap-4',
          dongles.length > 1 && 'items-start',
          dongles.length
            ? 'sm:grid-cols-2 min-[70rem]:grid-cols-[1fr_1fr_minmax(226px,0.8fr)]'
            : 'sm:grid-cols-2',
        )}
      >
        <HalfCard index={0} h={status.half[0]} info={info[Target.LEFT]} down={down} />
        <HalfCard index={1} h={status.half[1]} info={info[Target.RIGHT]} down={down} />
        {dongles.length > 0 && (
          <div
            className="flex flex-col gap-4 sm:col-span-2 min-[70rem]:col-span-1 [&>section:only-child]:flex-1"
            data-testid="dongles"
          >
            {dongles.map((d, i) => (
              <DongleCard key={d.slot ?? 'one'} {...d} index={i} />
            ))}
          </div>
        )}
      </div>

      {status.half.some((h) => h.link !== Link.UP) && (
        <p className="text-muted-foreground mt-6 flex items-start gap-2 text-sm">
          <Plug className="mt-0.5 size-4 shrink-0" />
          {t(
            status.via === Via.DONGLE && status.half[0].link !== Link.UP
              ? 'overview.relayOffline'
              : 'overview.offlineHint',
          )}
        </p>
      )}
    </div>
  )
}
