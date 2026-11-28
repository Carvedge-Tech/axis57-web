/** Firmware bundled with the site (public/firmware/manifest.json, scripts/firmware-manifest.mjs). */
export type FwTarget = 'dongle' | 'left' | 'right'

export interface FwFile {
  target: FwTarget
  hw: number
  name: string
  size: number
  sha256: string
}

export interface FwManifest {
  version: string
  date: string
  files: FwFile[]
}

export const TARGET_OF_ID: FwTarget[] = ['dongle', 'left', 'right']

const BASE = `${import.meta.env.BASE_URL}firmware/`

function valid(m: unknown): m is FwManifest {
  const o = m as FwManifest
  return (
    !!o &&
    typeof o.version === 'string' &&
    Array.isArray(o.files) &&
    o.files.every(
      (f) => typeof f.name === 'string' && typeof f.hw === 'number' && /^[0-9a-f]{64}$/.test(f.sha256),
    )
  )
}

/** null when the site was built without firmware. */
export async function loadManifest(fetcher: typeof fetch = fetch): Promise<FwManifest | null> {
  try {
    const r = await fetcher(`${BASE}manifest.json`, { cache: 'no-cache' })
    if (!r.ok) return null
    const m = await r.json()
    return valid(m) ? m : null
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
  if ((await sha256Hex(data)) !== f.sha256) throw new Error('checksum mismatch')
  return data
}
