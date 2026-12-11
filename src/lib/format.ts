import { Hw } from '@/protocol/constants'

export function hardwareName(hw: number): string | null {
  switch (hw) {
    case Hw.DONGLE:
      return 'AXIS-57 dongle'
    case Hw.DONGLE833:
      return 'AXIS-57 dongle (nRF52833)'
    case Hw.PCA10059:
      return 'nRF52840 Dongle'
    case Hw.PROMICRO_DONGLE:
    case Hw.PROMICRO_LEFT:
    case Hw.PROMICRO_RIGHT:
      return 'Pro Micro nRF52840'
    case Hw.LEFT:
    case Hw.RIGHT:
      return 'AXIS-57 rev B'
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
