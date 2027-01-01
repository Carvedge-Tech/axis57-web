/**
 * Firmware versions as the firmware reports them: `git describe` of a
 * release (`v0.2.0`, `v0.2.0-3-gabc1234`, `...-dirty`) or `dev`.
 */
export interface Version {
  major: number
  minor: number
  patch: number
  pre: string | null // -rc1 etc.
  commits: number // commits after the tag
  dirty: boolean
}

const RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.]+?))??(?:-(\d+)-g[0-9a-f]+)?(-dirty)?(?:\+.*)?$/

export function parseVersion(s: string): Version | null {
  const m = RE.exec(s.trim())
  if (!m) return null
  return {
    major: +m[1],
    minor: +m[2],
    patch: +m[3],
    pre: m[4] ?? null,
    commits: m[5] ? +m[5] : 0,
    dirty: !!m[6],
  }
}

/** <0 if a is older than b, 0 same, >0 newer; null when either is unknown. */
export function compareVersions(a: string, b: string): number | null {
  const x = parseVersion(a)
  const y = parseVersion(b)
  if (!x || !y) return null
  for (const k of ['major', 'minor', 'patch'] as const) if (x[k] !== y[k]) return x[k] - y[k]
  // a pre-release comes before its release
  if (x.pre !== y.pre) {
    if (x.pre === null) return 1
    if (y.pre === null) return -1
    return x.pre < y.pre ? -1 : 1
  }
  return x.commits - y.commits
}

export type UpdateState = 'current' | 'newer' | 'update' | 'optional' | 'unknown'

/** How @p installed relates to the bundled @p latest. */
export function updateState(
  installed: string | null | undefined,
  latest: string | null | undefined,
  recommended?: string,
): UpdateState {
  if (!installed || !latest) return 'unknown'
  const c = compareVersions(installed, latest)
  if (c === null) return 'unknown'
  if (c === 0) return 'current'
  if (c > 0) return 'newer'
  // The board-specific minimum determines urgency, never whether a newer release exists.
  return recommended && (compareVersions(installed, recommended) ?? -1) >= 0 ? 'optional' : 'update'
}
