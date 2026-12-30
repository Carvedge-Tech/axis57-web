import { useContext, type ReactNode } from 'react'
import {
  ArrowBigUp,
  ArrowBigUpDash,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightToLine,
  ArrowUp,
  Radio,
  Bluetooth,
  BluetoothOff,
  CornerDownLeft,
  Delete,
  LayoutGrid,
  Lock,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Speech,
  Usb,
  Volume1,
  Volume2,
  VolumeX,
  type LucideIcon,
} from 'lucide-react'
import type { CapLabel } from '@/keys/labels'
import { cn } from '@/lib/utils'
import { MacLayout } from './layout-context'
import { SystemIcon } from '../system-label'

// US legends from axis57/keycaps/keymap.json, indexed by binding so remaps follow the key.
const shifted: Record<string, string> = {
  '1': '!',
  '2': '@',
  '3': '#',
  '4': '$',
  '5': '%',
  '6': '^',
  '7': '&',
  '8': '*',
  '9': '(',
  '0': ')',
  '`': '~',
  '-': '_',
  '=': '+',
  '[': '{',
  ']': '}',
  '\\': '|',
  ';': ':',
  "'": '"',
  ',': '<',
  '.': '>',
  '/': '?',
}

// Match the Lucide set used for the factory artwork. Other keys keep their printed names.
const icons: Record<string, LucideIcon> = {
  Tab: ArrowRightToLine,
  Caps: ArrowBigUpDash,
  Shift: ArrowBigUp,
  Enter: CornerDownLeft,
  Bksp: Delete,
  '←': ArrowLeft,
  '→': ArrowRight,
  '↑': ArrowUp,
  '↓': ArrowDown,
  '⏭': SkipForward,
  '⏮': SkipBack,
  Mute: VolumeX,
  'Vol+': Volume2,
  'Vol−': Volume1,
}
const names: Record<string, string> = {
  '←': 'Left',
  '→': 'Right',
  '↑': 'Up',
  '↓': 'Down',
  '⏭': 'Next',
  '⏮': 'Prev',
}

function NamedGlyph({ glyph, name }: { glyph: ReactNode; name: string }) {
  return (
    <span className="inline-flex flex-col items-center justify-center gap-[0.24em] align-middle font-medium leading-none">
      <span aria-hidden="true" className="flex items-center text-[1.26em]">
        {glyph}
      </span>
      <span className="text-[0.8em] tracking-tight whitespace-nowrap">{name}</span>
    </span>
  )
}

export function KeySymbol({
  text,
  mac,
  stacked = false,
  compact = false,
  pair = false,
  shiftOnly = false,
}: {
  text: string
  mac: boolean
  stacked?: boolean
  compact?: boolean
  pair?: boolean
  shiftOnly?: boolean
}) {
  const upper = shifted[text]
  if (upper && shiftOnly) return <span className="text-[1.22em] font-medium">{upper}</span>
  if (upper && pair) {
    const number = /^[0-9]$/.test(text)
    return (
      <span
        className="inline-flex flex-col items-center gap-[0.12em] align-middle leading-none font-medium"
        title={text + ' · Shift + ' + text + ' → ' + upper}
      >
        <span className={number ? 'text-[0.86em]' : 'text-[1.15em]'}>{upper}</span>
        <span className={number ? 'text-[1.24em]' : 'text-[1.15em]'}>{text}</span>
      </span>
    )
  }
  const right = ['RGUI', 'RCtrl', 'RAlt', 'RShift'].includes(text)
  const key = right ? text.slice(1) : text
  const Icon = icons[key]
  let glyph: ReactNode = Icon ? <Icon size="1em" /> : null
  let name = names[key] ?? key
  if (key === 'GUI') {
    glyph = mac ? '⌘' : <LayoutGrid size="1em" />
    name = mac ? 'Cmd' : 'Win'
  } else if (mac && key === 'Alt') {
    glyph = '⌥'
    name = 'Opt'
  } else if (mac && key === 'Ctrl') glyph = '⌃'
  else if (key === '⏯') {
    glyph = (
      <>
        <Play size="0.88em" />
        <Pause size="0.88em" />
      </>
    )
    name = 'Play'
  }
  if (!glyph) return text
  if (right) name = 'R' + name
  if (stacked) return <NamedGlyph glyph={glyph} name={name} />
  return (
    <span className="inline-flex items-center gap-[0.25em]" title={name}>
      {glyph}
      {compact ? (right ? 'R' : '') : name}
    </span>
  )
}

export function CapContent({
  label,
  inherited,
  base = true,
}: {
  label: CapLabel
  inherited?: CapLabel | null
  base?: boolean
}) {
  const mac = useContext(MacLayout)
  switch (label.kind) {
    case 'key': {
      const key = label.parts[label.parts.length - 1]
      const mods = label.parts.slice(0, -1)
      const shiftOnly = mods.length === 1 && (mods[0] === 'Shift' || mods[0] === 'RShift')
      if (mods.length === 0 || (shiftOnly && shifted[key])) {
        return (
          <span
            className={cn(
              'font-medium',
              key.length > 6
                ? 'text-[0.72em]'
                : key.length === 1 && !shifted[key]
                  ? 'text-[1.16em]'
                  : 'text-[1em]',
            )}
          >
            <KeySymbol text={key} mac={mac} stacked pair={base} shiftOnly={shiftOnly} />
          </span>
        )
      }
      return (
        <span className="flex flex-col items-center leading-none">
          <span className="text-muted-foreground mb-[0.28em] text-[0.65em] font-medium">
            {mods.map((m, i) => (
              <span key={m}>
                {i > 0 && '+'}
                <KeySymbol text={m} mac={mac} compact />
              </span>
            ))}
          </span>
          <span className="font-medium">{key === 'GUI' || key === 'RGUI' ? (mac ? 'Cmd' : 'Win') : key}</span>
        </span>
      )
    }
    case 'consumer':
      return <KeySymbol text={label.text} mac={mac} stacked />
    case 'layer':
      return (
        <span className="flex items-center gap-[0.3em] font-semibold">
          <span className={cn('size-[0.5em] rounded-full', label.layer === 1 ? 'bg-fn' : 'bg-sys')} />#
          {label.layer}
        </span>
      )
    case 'mic':
      return <NamedGlyph glyph={<Speech size="1em" />} name="Mic" />
    case 'action': {
      if (label.id === 'mac') return <NamedGlyph glyph={<SystemIcon mac />} name="Mac" />
      const Icon =
        label.id === 'usb'
          ? Usb
          : label.id === 'bt'
            ? Bluetooth
            : label.id === 'dongle'
              ? Radio
              : label.id === 'btClear'
                ? BluetoothOff
                : null
      return (
        <span className="text-sys font-semibold">
          {Icon ? <NamedGlyph glyph={<Icon size="1em" />} name={label.text} /> : label.text}
        </span>
      )
    }
    case 'trans':
      return inherited ? (
        <span className="opacity-35">
          <CapContent label={inherited} base={false} />
        </span>
      ) : (
        <span className="text-muted-foreground/50 text-[0.9em]">▽</span>
      )
    default:
      return <span className="text-muted-foreground/40 text-[0.9em]">—</span>
  }
}
export function LockBadge() {
  return (
    <span className="text-muted-foreground/70 absolute inset-e-[7%] top-[6%]">
      <Lock className="size-[0.7em]" strokeWidth={2.4} />
    </span>
  )
}
