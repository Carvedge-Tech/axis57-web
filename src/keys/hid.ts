/**
 * HID keyboard and consumer usages: names, KeyboardEvent.code mapping and
 * picker groups. Labels are the US-layout key caps; what a key types depends
 * on the computer's keyboard layout.
 */

export type KeyGroup =
  | 'letters'
  | 'digits'
  | 'basic'
  | 'symbols'
  | 'function'
  | 'navigation'
  | 'numpad'
  | 'modifiers'
  | 'international'
  | 'system'

export interface KeyUsage {
  usage: number
  label: string // short label for a key cap
  name: string // English name (search, tooltips)
  code?: string // KeyboardEvent.code
  group: KeyGroup
}

const K = (usage: number, label: string, group: KeyGroup, code?: string, name = label): KeyUsage => ({
  usage,
  label,
  name,
  code,
  group,
})

const letters = Array.from({ length: 26 }, (_, i) => {
  const c = String.fromCharCode(65 + i)
  return K(0x04 + i, c, 'letters', `Key${c}`)
})
const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d, i) => K(0x1e + i, String(d), 'digits', `Digit${d}`))
const fkeys = [
  ...Array.from({ length: 12 }, (_, i) => K(0x3a + i, `F${i + 1}`, 'function', `F${i + 1}`)),
  ...Array.from({ length: 12 }, (_, i) => K(0x68 + i, `F${i + 13}`, 'function', `F${i + 13}`)),
]

export const KEY_USAGES: KeyUsage[] = [
  ...letters,
  ...digits,
  K(0x28, 'Enter', 'basic', 'Enter'),
  K(0x29, 'Esc', 'basic', 'Escape', 'Escape'),
  K(0x2a, 'Bksp', 'basic', 'Backspace', 'Backspace'),
  K(0x2b, 'Tab', 'basic', 'Tab'),
  K(0x2c, 'Space', 'basic', 'Space'),
  K(0x39, 'Caps', 'basic', 'CapsLock', 'Caps Lock'),
  K(0x65, 'Menu', 'basic', 'ContextMenu', 'Menu (Application)'),
  K(0x2d, '-', 'symbols', 'Minus', 'Minus'),
  K(0x2e, '=', 'symbols', 'Equal', 'Equal'),
  K(0x2f, '[', 'symbols', 'BracketLeft', 'Left bracket'),
  K(0x30, ']', 'symbols', 'BracketRight', 'Right bracket'),
  K(0x31, '\\', 'symbols', 'Backslash', 'Backslash'),
  K(0x33, ';', 'symbols', 'Semicolon', 'Semicolon'),
  K(0x34, "'", 'symbols', 'Quote', 'Quote'),
  K(0x35, '`', 'symbols', 'Backquote', 'Grave accent'),
  K(0x36, ',', 'symbols', 'Comma', 'Comma'),
  K(0x37, '.', 'symbols', 'Period', 'Period'),
  K(0x38, '/', 'symbols', 'Slash', 'Slash'),
  ...fkeys,
  K(0x46, 'PrtSc', 'navigation', 'PrintScreen', 'Print Screen'),
  K(0x47, 'ScrLk', 'navigation', 'ScrollLock', 'Scroll Lock'),
  K(0x48, 'Pause', 'navigation', 'Pause'),
  K(0x49, 'Ins', 'navigation', 'Insert', 'Insert'),
  K(0x4a, 'Home', 'navigation', 'Home'),
  K(0x4b, 'PgUp', 'navigation', 'PageUp', 'Page Up'),
  K(0x4c, 'Del', 'navigation', 'Delete', 'Delete'),
  K(0x4d, 'End', 'navigation', 'End'),
  K(0x4e, 'PgDn', 'navigation', 'PageDown', 'Page Down'),
  K(0x4f, '→', 'navigation', 'ArrowRight', 'Right arrow'),
  K(0x50, '←', 'navigation', 'ArrowLeft', 'Left arrow'),
  K(0x51, '↓', 'navigation', 'ArrowDown', 'Down arrow'),
  K(0x52, '↑', 'navigation', 'ArrowUp', 'Up arrow'),
  K(0x53, 'NumLk', 'numpad', 'NumLock', 'Num Lock'),
  K(0x54, 'KP /', 'numpad', 'NumpadDivide', 'Keypad /'),
  K(0x55, 'KP *', 'numpad', 'NumpadMultiply', 'Keypad *'),
  K(0x56, 'KP -', 'numpad', 'NumpadSubtract', 'Keypad -'),
  K(0x57, 'KP +', 'numpad', 'NumpadAdd', 'Keypad +'),
  K(0x58, 'KP ↵', 'numpad', 'NumpadEnter', 'Keypad Enter'),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d, i) => K(0x59 + i, `KP ${d}`, 'numpad', `Numpad${d}`, `Keypad ${d}`)),
  K(0x62, 'KP 0', 'numpad', 'Numpad0', 'Keypad 0'),
  K(0x63, 'KP .', 'numpad', 'NumpadDecimal', 'Keypad .'),
  K(0x67, 'KP =', 'numpad', 'NumpadEqual', 'Keypad ='),
  K(0x85, 'KP ,', 'numpad', 'NumpadComma', 'Keypad ,'),
  K(0xe0, 'Ctrl', 'modifiers', 'ControlLeft', 'Left Ctrl'),
  K(0xe1, 'Shift', 'modifiers', 'ShiftLeft', 'Left Shift'),
  K(0xe2, 'Alt', 'modifiers', 'AltLeft', 'Left Alt'),
  K(0xe3, 'GUI', 'modifiers', 'MetaLeft', 'Left GUI (Win / ⌘)'),
  K(0xe4, 'RCtrl', 'modifiers', 'ControlRight', 'Right Ctrl'),
  K(0xe5, 'RShift', 'modifiers', 'ShiftRight', 'Right Shift'),
  K(0xe6, 'RAlt', 'modifiers', 'AltRight', 'Right Alt (AltGr)'),
  K(0xe7, 'RGUI', 'modifiers', 'MetaRight', 'Right GUI (Win / ⌘)'),
  K(0x32, '#~', 'international', 'IntlHash', 'Non-US # (ISO)'),
  K(0x64, '\\|', 'international', 'IntlBackslash', 'Non-US \\ (ISO)'),
  K(0x87, 'Ro', 'international', 'IntlRo', 'International 1 (Ro)'),
  K(0x88, 'Kana', 'international', 'KanaMode', 'Katakana / Hiragana'),
  K(0x89, '¥', 'international', 'IntlYen', 'International 3 (Yen)'),
  K(0x8a, 'Henk', 'international', 'Convert', 'Henkan (Convert)'),
  K(0x8b, 'Muhn', 'international', 'NonConvert', 'Muhenkan (Non-convert)'),
  K(0x90, 'Han/Yeong', 'international', 'Lang1', 'Lang 1 (Hangul / Kana)'),
  K(0x91, 'Hanja', 'international', 'Lang2', 'Lang 2 (Hanja / Eisu)'),
  K(0x66, 'Power', 'system', 'Power', 'Power'),
  K(0x7f, 'Mute', 'system', 'AudioVolumeMute', 'Mute (keyboard page)'),
]

export const KEY_BY_USAGE = new Map(KEY_USAGES.map((k) => [k.usage, k]))
export const KEY_BY_CODE = new Map(KEY_USAGES.filter((k) => k.code).map((k) => [k.code!, k]))

export function keyLabel(usage: number): string {
  return KEY_BY_USAGE.get(usage)?.label ?? `0x${usage.toString(16).padStart(2, '0').toUpperCase()}`
}

// ---- modifiers ---------------------------------------------------------------------

export const Mod = {
  LCTL: 0x01,
  LSFT: 0x02,
  LALT: 0x04,
  LGUI: 0x08,
  RCTL: 0x10,
  RSFT: 0x20,
  RALT: 0x40,
  RGUI: 0x80,
} as const

/** Modifier bit of a modifier usage (0xE0..0xE7), else 0. */
export const modOfUsage = (u: number) => (u >= 0xe0 && u <= 0xe7 ? 1 << (u - 0xe0) : 0)

const MOD_ORDER: [number, string][] = [
  [Mod.LCTL, 'Ctrl'],
  [Mod.LSFT, 'Shift'],
  [Mod.LALT, 'Alt'],
  [Mod.LGUI, 'GUI'],
  [Mod.RCTL, 'RCtrl'],
  [Mod.RSFT, 'RShift'],
  [Mod.RALT, 'RAlt'],
  [Mod.RGUI, 'RGUI'],
]

/** Labels of the modifiers in @p mods, in Ctrl Shift Alt GUI order. */
export function modLabels(mods: number): string[] {
  return MOD_ORDER.filter(([bit]) => mods & bit).map(([, l]) => l)
}

/** Chips of a modifiers + usage combination, e.g. ['Ctrl', 'Alt', 'F16']. */
export function comboParts(mods: number, usage: number): string[] {
  const parts = modLabels(mods)
  if (usage) parts.push(keyLabel(usage))
  return parts
}

// ---- hotkey value (mods << 8 | usage, settings 4..6) ---------------------------------

export const hotkeyMods = (v: number) => (v >> 8) & 0xff
export const hotkeyUsage = (v: number) => v & 0xff
export const makeHotkey = (mods: number, usage: number) => ((mods & 0xff) << 8) | (usage & 0xff)

/**
 * The combination a keydown produces, or null for a lone modifier (still
 * recording). Left / right modifiers are told apart through @p held, the
 * modifier codes currently down.
 */
export function comboFromEvent(
  e: Pick<KeyboardEvent, 'code'>,
  held: ReadonlySet<string>,
): { mods: number; usage: number } | null {
  let mods = 0
  for (const code of held) mods |= modOfUsage(KEY_BY_CODE.get(code)?.usage ?? 0)
  const k = KEY_BY_CODE.get(e.code)
  if (!k || k.group === 'modifiers') return null
  return { mods, usage: k.usage }
}

// ---- consumer usages -------------------------------------------------------------------

export interface ConsumerUsage {
  usage: number
  label: string
  name: string
}

export const CONSUMER_USAGES: ConsumerUsage[] = [
  { usage: 0xcd, label: '⏯', name: 'Play / Pause' },
  { usage: 0xb5, label: '⏭', name: 'Next track' },
  { usage: 0xb6, label: '⏮', name: 'Previous track' },
  { usage: 0xb7, label: '⏹', name: 'Stop' },
  { usage: 0xe2, label: 'Mute', name: 'Mute' },
  { usage: 0xe9, label: 'Vol+', name: 'Volume up' },
  { usage: 0xea, label: 'Vol−', name: 'Volume down' },
  { usage: 0x6f, label: 'Bri+', name: 'Brightness up' },
  { usage: 0x70, label: 'Bri−', name: 'Brightness down' },
  { usage: 0x192, label: 'Calc', name: 'Calculator' },
  { usage: 0x18a, label: 'Mail', name: 'Mail' },
  { usage: 0x194, label: 'Files', name: 'File browser' },
  { usage: 0x223, label: 'Web', name: 'Browser home' },
  { usage: 0x221, label: 'Search', name: 'Search' },
  { usage: 0x224, label: 'Back', name: 'Browser back' },
  { usage: 0x225, label: 'Fwd', name: 'Browser forward' },
  { usage: 0x227, label: 'Reload', name: 'Browser refresh' },
  { usage: 0x22a, label: 'Fav', name: 'Bookmarks' },
  { usage: 0x29f, label: 'Exposé', name: 'Mission Control / Task view' },
  { usage: 0x2a0, label: 'Apps', name: 'Launchpad / App switcher' },
]

export const CONSUMER_BY_USAGE = new Map(CONSUMER_USAGES.map((c) => [c.usage, c]))

export function consumerLabel(usage: number): string {
  return CONSUMER_BY_USAGE.get(usage)?.label ?? `CC ${usage.toString(16).toUpperCase()}`
}
