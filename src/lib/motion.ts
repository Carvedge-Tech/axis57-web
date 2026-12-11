/**
 * Shared motion values. Every animation runs inside <MotionConfig
 * reducedMotion="user"> (App), so the system setting turns them off.
 */

/** Ease-out used for entrances. */
export const EASE = [0.22, 1, 0.36, 1] as const

/** Seconds the light takes to cross the keyboard. */
export const SWEEP_S = 1.4
/** Seconds one cap stays lit while the light passes. */
export const SWEEP_CAP_S = 0.9
/** Pause between two idle sweeps on the connect page. */
export const SWEEP_PAUSE_S = 2.6

/** Delay (s) of the sweep at @p x across [x0, x0 + span], scaled to @p total seconds. */
export function sweepDelay(x: number, x0: number, span: number, total = SWEEP_S) {
  if (span <= 0) return 0
  const f = Math.min(1, Math.max(0, (x - x0) / span))
  return f * total
}

/** Seconds a half takes to fly from the connect page into its card. */
export const FLY_S = 0.55

/** A card mounting this soon after the connection came up greets it with a sweep. */
export const LANDING_MS = 1500

/** True right after connecting (not when coming back to the page later). */
export function justConnected(connectedAt: number | null, now = Date.now()) {
  return connectedAt !== null && now - connectedAt >= 0 && now - connectedAt < LANDING_MS
}
