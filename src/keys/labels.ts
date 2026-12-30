/** What a binding looks like on a key cap and in lists. */
import type { Binding } from '@/protocol/codec'
import { BindingType as T, SlotType } from '@/protocol/constants'
import { Action } from './default-keymap'
import { comboParts, consumerLabel, KEY_BY_USAGE, CONSUMER_BY_USAGE, modLabels } from './hid'

export type CapLabel =
  | { kind: 'key'; parts: string[]; name: string } // parts: modifiers + key
  | { kind: 'consumer'; text: string; name: string }
  | { kind: 'layer'; layer: number }
  | { kind: 'mic'; parts: string[] }
  | { kind: 'action'; id: string; text: string } // i18n key keymap.action.<id>
  | { kind: 'trans' }
  | { kind: 'none' }

export function slotLabel(index: number, types?: number[]) {
  const n = index + 1
  switch (types?.[index]) {
    case SlotType.BT:
      return { id: 'bt', text: 'BT' + n }
    case SlotType.DONGLE:
      return { id: 'dongle', text: 'RF' + n }
    case SlotType.EMPTY:
      return { id: 'empty', text: '–' + n }
    default:
      return { id: 'slot', text: '#' + n }
  }
}
export function capLabel(b: Binding, types?: number[]): CapLabel {
  switch (b.type) {
    case T.KEY: {
      const k = KEY_BY_USAGE.get(b.p2)
      return {
        kind: 'key',
        parts: comboParts(b.p1, b.p2),
        name: [...modLabels(b.p1), k?.name ?? ''].filter(Boolean).join(' + '),
      }
    }
    case T.CONSUMER:
      return {
        kind: 'consumer',
        text: consumerLabel(b.p2),
        name: CONSUMER_BY_USAGE.get(b.p2)?.name ?? consumerLabel(b.p2),
      }
    case T.MO:
    case T.TG:
      return { kind: 'layer', layer: b.p1 }
    case T.MIC:
      return { kind: 'mic', parts: comboParts(b.p1, b.p2) }
    case T.HOLD_ACT:
    case T.ACTION:
      switch (b.p1) {
        case Action.SLOT:
          return { kind: 'action', ...slotLabel(b.p2, types) }
        case Action.BT_SELECT:
          return { kind: 'action', id: 'bt', text: `BT${b.p2 + 1}` }
        case Action.MODE_DONGLE:
          return { kind: 'action', id: 'dongle', text: '2.4G' }
        case Action.MODE_WIRED:
          return { kind: 'action', id: 'usb', text: 'USB' }
        case Action.BT_CLEAR:
          return { kind: 'action', id: 'btClear', text: 'BT ✕' }
        case Action.MAC_TOGGLE:
          return { kind: 'action', id: 'mac', text: 'Mac' }
        case Action.BOOTLOADER:
          return b.p2 === 1 ? { kind: 'none' } : { kind: 'action', id: 'boot', text: 'Boot' }
        default:
          return { kind: 'action', id: 'other', text: '?' }
      }
    case T.TRANS:
      return { kind: 'trans' }
    default:
      return { kind: 'none' }
  }
}

export const sameBinding = (a: Binding, b: Binding) => a.type === b.type && a.p1 === b.p1 && a.p2 === b.p2
