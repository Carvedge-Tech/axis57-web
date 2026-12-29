/**
 * The firmware's default keymap (axis57-fw lib/default_keymap/default_keymap.c),
 * as [layer][position] bindings. default-keymap.test.ts checks it against the
 * firmware through the CRC of the default configuration blob.
 */
import type { Binding } from '@/protocol/codec'
import { BindingType as T } from '@/protocol/constants'
import { Mod } from './hid'

export const Action = {
  MIC_TOGGLE: 1,
  MIC_PTT: 2,
  BOOTLOADER: 3,
  BT_SELECT: 4,
  BT_CLEAR: 5,
  BT_NEXT: 6,
  BT_PREV: 7,
  RESET: 8,
  MODE_DONGLE: 9, // old 2.4G key, upgraded to SLOT 3 by the firmware
  SLOT: 10, // wireless slot p2 + 1 (was MODE_BLE, same value)
  HOLD_ARMED: 11,
  MAC_TOGGLE: 12,
  MODE_WIRED: 13,
} as const

const ___: Binding = { type: T.TRANS, p1: 0, p2: 0 }
const XXX: Binding = { type: T.NONE, p1: 0, p2: 0 }
const K = (u: number, m = 0): Binding => ({ type: T.KEY, p1: m, p2: u })
const CC = (u: number): Binding => ({ type: T.CONSUMER, p1: 0, p2: u })
const MO = (l: number): Binding => ({ type: T.MO, p1: l, p2: 0 })
const HOLD = (a: number, p = 0): Binding => ({ type: T.HOLD_ACT, p1: a, p2: p })
const MIC = (m: number, u: number): Binding => ({ type: T.MIC, p1: m, p2: u })

// usages
const A = (c: string) => 0x04 + c.charCodeAt(0) - 65
const N = (d: number) => (d === 0 ? 0x27 : 0x1d + d)
const F = (n: number) => (n <= 12 ? 0x39 + n : 0x67 + n - 12)
const ENT = 0x28,
  ESC = 0x29,
  BSPC = 0x2a,
  TAB = 0x2b,
  SPC = 0x2c,
  MINS = 0x2d,
  EQL = 0x2e
const LBRC = 0x2f,
  RBRC = 0x30,
  BSLS = 0x31,
  SCLN = 0x33,
  QUOT = 0x34,
  GRV = 0x35
const COMM = 0x36,
  DOT = 0x37,
  SLSH = 0x38,
  CAPS = 0x39
const PSCR = 0x46,
  INS = 0x49,
  HOME = 0x4a,
  PGUP = 0x4b,
  DEL = 0x4c,
  END = 0x4d,
  PGDN = 0x4e
const RGHT = 0x4f,
  LEFT = 0x50,
  DOWN = 0x51,
  UP = 0x52
const LCTL = 0xe0,
  LSFT = 0xe1,
  LALT = 0xe2,
  LGUI = 0xe3
const MIC_MODS = Mod.LCTL | Mod.LALT

/**
 * Visual order like the firmware's LAYOUT(): rows 0-3 are 6 left keys then 6
 * right keys (right half right-to-left = col 5..0); row 4 is left cols 1-4,
 * then right col 5 (mic) and cols 4..1.
 */
function layout(...k: Binding[]): Binding[] {
  if (k.length !== 57) throw new Error(`layout: ${k.length} keys`)
  const m: Binding[] = Array.from({ length: 60 }, () => XXX)
  let i = 0
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 6; col++) m[row * 6 + col] = k[i++]
    for (let col = 5; col >= 0; col--) m[30 + row * 6 + col] = k[i++]
  }
  for (let col = 1; col <= 4; col++) m[24 + col] = k[i++]
  for (let col = 5; col >= 1; col--) m[54 + col] = k[i++]
  return m
}

const t = (n: number) => Array.from({ length: n }, () => ___)

export const DEFAULT_KEYMAP: Binding[][] = [
  // BASE
  layout(
    K(ESC),
    K(N(1)),
    K(N(2)),
    K(N(3)),
    K(N(4)),
    K(N(5)),
    K(N(6)),
    K(N(7)),
    K(N(8)),
    K(N(9)),
    K(N(0)),
    K(GRV),
    K(TAB),
    K(A('Q')),
    K(A('W')),
    K(A('E')),
    K(A('R')),
    K(A('T')),
    K(A('Y')),
    K(A('U')),
    K(A('I')),
    K(A('O')),
    K(A('P')),
    K(MINS),
    K(CAPS),
    K(A('A')),
    K(A('S')),
    K(A('D')),
    K(A('F')),
    K(A('G')),
    K(A('H')),
    K(A('J')),
    K(A('K')),
    K(A('L')),
    K(SCLN),
    K(QUOT),
    K(LSFT),
    K(A('Z')),
    K(A('X')),
    K(A('C')),
    K(A('V')),
    K(A('B')),
    K(A('N')),
    K(A('M')),
    K(COMM),
    K(DOT),
    K(SLSH),
    K(BSLS),
    K(LALT),
    MO(2),
    K(SPC),
    K(LCTL),
    MIC(MIC_MODS, F(16)),
    K(ENT),
    K(BSPC),
    MO(1),
    K(LGUI),
  ),
  // FN
  layout(
    ...t(12),
    K(F(1)),
    K(F(2)),
    K(F(3)),
    K(F(4)),
    K(F(5)),
    K(F(6)),
    ___,
    K(LBRC),
    K(UP),
    K(RBRC),
    ___,
    ___,
    K(F(7)),
    K(F(8)),
    K(F(9)),
    K(F(10)),
    K(F(11)),
    K(F(12)),
    K(LBRC, Mod.LSFT),
    K(LEFT),
    K(DOWN),
    K(RGHT),
    K(RBRC, Mod.LSFT),
    ___,
    ...t(6),
    ___,
    K(MINS, Mod.LSFT),
    K(EQL, Mod.LSFT),
    K(MINS),
    K(EQL),
    K(DEL),
    ...t(4),
    MIC(MIC_MODS, F(17)),
    ...t(4),
  ),
  // SYS
  layout(
    HOLD(Action.MODE_WIRED),
    HOLD(Action.SLOT, 0),
    HOLD(Action.SLOT, 1),
    HOLD(Action.SLOT, 2),
    HOLD(Action.SLOT, 3),
    HOLD(Action.BT_CLEAR),
    HOLD(Action.SLOT, 4),
    HOLD(Action.SLOT, 5),
    HOLD(Action.SLOT, 6),
    HOLD(Action.SLOT, 7),
    HOLD(Action.SLOT, 8),
    HOLD(Action.SLOT, 9),
    ___,
    K(PSCR),
    K(INS),
    K(HOME),
    K(PGUP),
    ___,
    HOLD(Action.MAC_TOGGLE),
    K(N(7)),
    K(N(8)),
    K(N(9)),
    K(EQL, Mod.LSFT),
    K(MINS),
    ___,
    ___,
    ___,
    K(END),
    K(PGDN),
    ___,
    ___,
    K(N(4)),
    K(N(5)),
    K(N(6)),
    K(N(8), Mod.LSFT),
    K(SLSH),
    CC(0xb6),
    CC(0xcd),
    CC(0xb5),
    CC(0xea),
    CC(0xe9),
    CC(0xe2),
    K(N(0)),
    K(N(1)),
    K(N(2)),
    K(N(3)),
    K(EQL),
    ___,
    ...t(4),
    MIC(MIC_MODS, F(18)),
    ...t(4),
  ),
  // ADJ (FN + SYS held): bootloader keys
  layout(
    HOLD(Action.BOOTLOADER, 0),
    ...t(5),
    ...t(4),
    XXX, // Block the old dongle boot key, including SYS slot 9 underneath.
    HOLD(Action.BOOTLOADER, 0),
    ...t(36),
    ...t(9),
  ),
]
