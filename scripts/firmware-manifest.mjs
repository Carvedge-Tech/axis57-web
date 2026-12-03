// Bundle firmware with the site: copy the UF2 images of a firmware release
// (axis57-fw scripts/release.sh output) to public/firmware/ and write
// public/firmware/manifest.json, which the Firmware page reads.
//
//   node scripts/firmware-manifest.mjs [dist/<version> dir]
//
// Default: the newest release in ../axis57-fw/dist (or $AXIS57_FW/dist).
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'

// image name prefix -> target and hardware id (docs/CONFIG_PROTOCOL.md)
export const IMAGES = {
  'axis57-dongle': { target: 'dongle', hw: 1 },
  'axis57-dongle833': { target: 'dongle', hw: 4 },
  'promicro-dongle': { target: 'dongle', hw: 3 },
  'axis57-left': { target: 'left', hw: 16 },
  'axis57-right': { target: 'right', hw: 17 },
  'promicro-left': { target: 'left', hw: 18 },
  'promicro-right': { target: 'right', hw: 19 },
}

const semver = (v) => (/^v(\d+)\.(\d+)\.(\d+)$/.exec(v) ?? []).slice(1).map(Number)

function newestRelease(dist) {
  const rel = readdirSync(dist).filter((d) => semver(d).length === 3)
  rel.sort((a, b) => {
    const x = semver(a)
    const y = semver(b)
    return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
  })
  return rel.length ? path.join(dist, rel.at(-1)) : null
}

export function buildManifest(dir) {
  const version = path.basename(dir)
  const files = []
  for (const f of readdirSync(dir).sort()) {
    const m = /^(.+)-(v[^/]+)\.uf2$/.exec(f)
    if (!m || m[2] !== version || !IMAGES[m[1]]) continue
    const data = readFileSync(path.join(dir, f))
    files.push({
      ...IMAGES[m[1]],
      name: f,
      size: data.length,
      sha256: createHash('sha256').update(data).digest('hex'),
    })
  }
  return { version, date: statSync(dir).mtime.toISOString().slice(0, 10), files }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fw = process.env.AXIS57_FW ?? path.resolve(import.meta.dirname, '../../axis57-fw')
  const dir = process.argv[2] ?? newestRelease(path.join(fw, 'dist'))
  if (!dir || !existsSync(dir)) {
    console.error(
      'no firmware release found (run scripts/release.sh in axis57-fw, or pass a dist/<version> dir)',
    )
    process.exit(1)
  }
  const out = path.resolve(import.meta.dirname, '../public/firmware')
  rmSync(out, { recursive: true, force: true })
  mkdirSync(out, { recursive: true })
  const manifest = buildManifest(dir)
  for (const f of manifest.files) copyFileSync(path.join(dir, f.name), path.join(out, f.name))
  writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`firmware ${manifest.version}: ${manifest.files.map((f) => f.name).join(', ')}`)
}
