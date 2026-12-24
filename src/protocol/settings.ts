/**
 * Settings of the configuration protocol: ranges and defaults, mirrored from
 * axis57-fw lib/user_cfg (the firmware checks them again).
 */
import { Setting, type SettingName } from './constants'

export interface SettingMeta {
  id: number
  name: SettingName
  min: number
  max: number
  def: number
  kind: 'ms' | 'minutes' | 'percent' | 'hotkey' | 'boolean' | 'effect' | 'color'
}

export const SETTINGS: SettingMeta[] = [
  { id: Setting.HOLD_SHORT_MS, name: 'HOLD_SHORT_MS', min: 200, max: 3000, def: 1000, kind: 'ms' },
  { id: Setting.HOLD_LONG_MS, name: 'HOLD_LONG_MS', min: 500, max: 5000, def: 2000, kind: 'ms' },
  { id: Setting.MIC_TAIL_MS, name: 'MIC_TAIL_MS', min: 0, max: 1000, def: 150, kind: 'ms' },
  { id: Setting.MIC_HOTKEY_BASE, name: 'MIC_HOTKEY_BASE', min: 0, max: 0xffff, def: 0x056b, kind: 'hotkey' },
  { id: Setting.MIC_HOTKEY_FN, name: 'MIC_HOTKEY_FN', min: 0, max: 0xffff, def: 0x056c, kind: 'hotkey' },
  { id: Setting.MIC_HOTKEY_SYS, name: 'MIC_HOTKEY_SYS', min: 0, max: 0xffff, def: 0x056d, kind: 'hotkey' },
  { id: Setting.SLEEP_MIN, name: 'SLEEP_MIN', min: 0, max: 240, def: 30, kind: 'minutes' },
  { id: Setting.LED_MAX_PCT, name: 'LED_MAX_PCT', min: 1, max: 100, def: 12, kind: 'percent' },
  { id: Setting.MIC_CANCEL_ON_KEY, name: 'MIC_CANCEL_ON_KEY', min: 0, max: 1, def: 0, kind: 'boolean' },
  { id: Setting.MIC_LED_EFFECT, name: 'MIC_LED_EFFECT', min: 0, max: 2, def: 0, kind: 'effect' },
  { id: Setting.MIC_LED_COLOR_A, name: 'MIC_LED_COLOR_A', min: 0, max: 0xffff, def: 0x2807, kind: 'color' },
  { id: Setting.MIC_LED_COLOR_B, name: 'MIC_LED_COLOR_B', min: 0, max: 0xffff, def: 0x07ff, kind: 'color' },
  {
    id: Setting.MIC_LED_RAINBOW_MS,
    name: 'MIC_LED_RAINBOW_MS',
    min: 1000,
    max: 20000,
    def: 6000,
    kind: 'ms',
  },
  { id: Setting.MIC_LED_BLINK_MS, name: 'MIC_LED_BLINK_MS', min: 100, max: 5000, def: 500, kind: 'ms' },
]

export const SETTING_BY_ID = new Map(SETTINGS.map((s) => [s.id, s]))

export type SettingValues = Record<number, number>

export const DEFAULT_SETTINGS: SettingValues = Object.fromEntries(SETTINGS.map((s) => [s.id, s.def]))

/** Same rule as the firmware: in range; hotkeys need a usage 0x04..0xE7 or none. */
export function settingValid(id: number, v: number): boolean {
  const m = SETTING_BY_ID.get(id)
  if (!m || !Number.isInteger(v)) return false
  if (m.kind === 'hotkey') {
    const usage = v & 0xff
    return v >= 0 && v <= 0xffff && (usage === 0 || (usage >= 0x04 && usage <= 0xe7))
  }
  return v >= m.min && v <= m.max
}
