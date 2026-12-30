/**
 * Which bindings may change: mirrors axis57-fw lib/user_cfg (the dongle
 * enforces it; the page uses it to show locks before asking).
 */
import { MIC_POS } from '@/data/layout'
import type { Binding } from '@/protocol/codec'
import { BindingType as T } from '@/protocol/constants'

const bit = (p: number) => 1n << BigInt(p)
const all = (ps: number[]) => ps.reduce((m, p) => m | bit(p), 0n)

export const NO_SWITCH = [24, 29, 54]
export const EXISTS_MASK = all(Array.from({ length: 60 }, (_, p) => p).filter((p) => !NO_SWITCH.includes(p)))

export const POS_MO_SYS = 26
export const POS_MO_FN = 56
export const POS_MAC = 41 // SYS + Y (was 35, SYS + 6, before the wireless slots)
export const SYS_FIXED = [0, 1, 2, 3, 4, 5, POS_MAC] // USB, slots 1-4, BT clear, Mac
/** Wireless slots the keymap can select (KME_ACT_SLOT p2 0..SLOTS_MAX - 1). */
export const SLOTS_MAX = 10
const ACT_SLOT = 10

export const LAYER = { BASE: 0, FN: 1, SYS: 2, ADJ: 3 } as const

export function lockedMask(layer: number): bigint {
  let m = all([POS_MO_SYS, POS_MO_FN, MIC_POS])
  if (layer === LAYER.SYS) m |= all(SYS_FIXED)
  if (layer >= LAYER.ADJ) m = (1n << 64n) - 1n
  return m & EXISTS_MASK
}

export type LockReason = 'layer' | 'mic' | 'system' | 'adj' | 'none'

/** Why @p pos on @p layer is fixed, or 'none'. */
export function lockReason(layer: number, pos: number): LockReason {
  if (!(lockedMask(layer) & bit(pos))) return 'none'
  if (layer >= LAYER.ADJ) return 'adj'
  if (pos === POS_MO_SYS || pos === POS_MO_FN) return 'layer'
  if (pos === MIC_POS) return 'mic'
  return 'system'
}

// ---- binding check (lib/user_cfg ucfg_binding_check) ---------------------------------

export type CheckResult = 'ok' | 'locked' | 'invalid'

const sameBinding = (a: Binding, b: Binding) => a.type === b.type && a.p1 === b.p1 && a.p2 === b.p2

/**
 * May @p b go to @p layer / @p pos? @p fixed is what a fixed position holds
 * now (it may only be written back unchanged).
 */
export function checkBinding(layer: number, pos: number, b: Binding, fixed: Binding): CheckResult {
  if (layer < 0 || layer > 3 || pos < 0 || pos >= 60) return 'invalid'
  if (!(EXISTS_MASK & bit(pos)) || lockedMask(layer) & bit(pos))
    return sameBinding(b, fixed) ? 'ok' : 'locked'
  switch (b.type) {
    case T.NONE:
      return b.p1 === 0 && b.p2 === 0 ? 'ok' : 'invalid'
    case T.TRANS:
      return layer !== LAYER.BASE && b.p1 === 0 && b.p2 === 0 ? 'ok' : 'invalid'
    case T.KEY:
      if (b.p2 === 0) return b.p1 > 0 && b.p1 <= 0xff ? 'ok' : 'invalid'
      return b.p2 >= 0x04 && b.p2 <= 0xe7 && b.p1 <= 0xff ? 'ok' : 'invalid'
    case T.CONSUMER:
      return b.p1 === 0 && b.p2 >= 1 && b.p2 <= 0x3ff ? 'ok' : 'invalid'
    case T.HOLD_ACT:
      return b.p1 === ACT_SLOT && b.p2 < SLOTS_MAX ? 'ok' : 'invalid'
    default:
      return 'invalid'
  }
}

export const isEditable = (layer: number, pos: number) =>
  (EXISTS_MASK & bit(pos)) !== 0n && (lockedMask(layer) & bit(pos)) === 0n
