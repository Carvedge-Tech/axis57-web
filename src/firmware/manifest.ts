import { Hw } from '@/protocol/constants'

/** Firmware bundled with the site (public/firmware/manifest.json, scripts/firmware-manifest.mjs). */
export type FwTarget = 'dongle' | 'left' | 'right'

export interface FwFile {
  target: FwTarget
  hw: number
  name: string
  size: number
  recommended?: string
  sha256: string
}

export interface FwManifest {
  version: string
  date: string
  changes?: { version: string; zh: string; en: string }[]
  files: FwFile[]
}

export const TARGET_OF_ID: FwTarget[] = ['dongle', 'left', 'right']

const BASE = `${import.meta.env.BASE_URL}firmware/`
const FORMAL_VERSION = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const RELEASE_DATE = /^\d{4}-\d{2}-\d{2}$/
const BOARD_HW: Record<FwTarget, number> = { dongle: Hw.DONGLE, left: Hw.LEFT, right: Hw.RIGHT }

function validDate(value: string) {
  if (!RELEASE_DATE.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value
}

function valid(m: unknown): m is FwManifest {
  const o = m as FwManifest
  if (
    !o ||
    typeof o.version !== 'string' ||
    !FORMAL_VERSION.test(o.version) ||
    typeof o.date !== 'string' ||
    !validDate(o.date) ||
    !Array.isArray(o.files) ||
    !o.files.length
  ) {
    return false
  }
  const names = new Set<string>()
  const hardware = new Set<number>()
  return o.files.every((f) => {
    if (
      !f ||
      !['dongle', 'left', 'right'].includes(f.target) ||
      f.hw !== BOARD_HW[f.target] ||
      f.name !== `axis57-${f.target}-${o.version}.uf2` ||
      !Number.isSafeInteger(f.size) ||
      f.size <= 0 ||
      (f.recommended !== undefined &&
        (typeof f.recommended !== 'string' || !FORMAL_VERSION.test(f.recommended))) ||
      !/^[0-9a-f]{64}$/.test(f.sha256) ||
      names.has(f.name) ||
      hardware.has(f.hw)
    ) {
      return false
    }
    names.add(f.name)
    hardware.add(f.hw)
    return true
  })
}

/** null when the site was built without firmware. */
export async function loadManifest(fetcher: typeof fetch = fetch): Promise<FwManifest | null> {
  try {
    const r = await fetcher(`${BASE}manifest.json`, { cache: 'no-cache' })
    if (!r.ok) return null
    const m = await r.json()
    if (!valid(m)) return null
    // An unavailable or malformed changelog must never prevent an update.
    if (
      m.changes !== undefined &&
      (!Array.isArray(m.changes) ||
        m.changes[0]?.version !== m.version ||
        m.changes.some(
          (c) => !FORMAL_VERSION.test(c?.version) || typeof c?.zh !== 'string' || typeof c?.en !== 'string',
        ))
    )
      return { version: m.version, date: m.date, files: m.files }
    return m
  } catch {
    return null
  }
}

/** The image for a board (by its hardware id). */
export function imageFor(m: FwManifest | null, hw: number): FwFile | null {
  return m?.files.find((f) => f.hw === hw) ?? null
}

export async function sha256Hex(data: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', data as Uint8Array<ArrayBuffer>)
  return Array.from(new Uint8Array(h), (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Download a bundled image and check its hash. */
export async function fetchImage(f: FwFile, fetcher: typeof fetch = fetch): Promise<Uint8Array> {
  const r = await fetcher(`${BASE}${f.name}`)
  if (!r.ok) throw new Error(`download failed: ${r.status}`)
  const data = new Uint8Array(await r.arrayBuffer())
  if (data.length !== f.size) throw new Error(`size mismatch: expected ${f.size}, got ${data.length}`)
  if ((await sha256Hex(data)) !== f.sha256) throw new Error('checksum mismatch')
  return data
}
