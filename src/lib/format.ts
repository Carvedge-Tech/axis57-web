import type { TFunction } from 'i18next'
import { Channel, Hw, SLOTS_MAX } from '@/protocol/constants'

/** Slots beyond BT3 use the slot number with an unknown legacy channel. */
export function channelLabel(t: TFunction, channel: number | null, slot: number | null) {
  if (channel === null) return null
  if (channel === Channel.WIRED) return t('overview.channelName.wired')
  const numbered = slot !== null && slot >= 0 && slot < SLOTS_MAX
  if (channel === Channel.DONGLE)
    return numbered ? t('overview.channelName.dongleSlot', { n: slot + 1 }) : t('overview.channelName.dongle')
  if (numbered && (channel === Channel.UNKNOWN || channel <= Channel.BT3))
    return t('overview.channelName.bt', { n: slot + 1 })
  return channel <= Channel.BT3 ? t('overview.channelName.bt', { n: channel + 1 }) : null
}

export function hardwareName(hw: number): string | null {
  switch (hw) {
    case Hw.DONGLE:
      return 'AXIS-57 dongle'
    case Hw.LEFT:
    case Hw.RIGHT:
      return 'AXIS-57'
    default:
      return null
  }
}

/** 0..4 bars from an ESB RSSI in dBm (0 = unknown). */
export function rssiBars(rssi: number): number {
  if (rssi === 0) return 0
  if (rssi >= -55) return 4
  if (rssi >= -65) return 3
  if (rssi >= -75) return 2
  return 1
}

export function batteryTone(pct: number | null) {
  if (pct === null) return 'text-muted-foreground/40'
  if (pct <= 10) return 'text-destructive'
  if (pct <= 25) return 'text-warn'
  return 'text-ok'
}
