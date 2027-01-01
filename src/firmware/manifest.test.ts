/// <reference types="node" />
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
// @ts-expect-error -- plain JS build script
import { buildManifest } from '../../scripts/firmware-manifest.mjs'
import { fetchImage, imageFor, loadManifest, sha256Hex, type FwManifest } from './manifest'

const resp = (body: unknown, ok = true) =>
  ({
    ok,
    status: ok ? 200 : 404,
    json: async () => body,
    arrayBuffer: async () => (body as Uint8Array).buffer,
  }) as unknown as Response

const REQUIRED = ['axis57-dongle', 'axis57-left', 'axis57-right']
const sum = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')

function release(version = 'v0.3.3', extra: Record<string, string | Buffer> = {}, sums?: string) {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), 'fw-')), version)
  mkdirSync(dir)
  const files: Record<string, string | Buffer> = Object.fromEntries(
    REQUIRED.map((name) => [`${name}-${version}.uf2`, `${name} image`]),
  )
  Object.assign(files, extra)
  for (const [name, data] of Object.entries(files)) writeFileSync(path.join(dir, name), data)
  writeFileSync(
    path.join(dir, 'SHA256SUMS'),
    sums ??
      Object.entries(files)
        .map(([name, data]) => `${sum(data)}  ${name}`)
        .join('\n') + '\n',
  )
  return dir
}

describe('firmware manifest build', () => {
  it.each(['v0.4.1', 'v0.4.2', 'v0.4.3', 'v0.4.4', 'v0.4.5'])(
    'recommends only the left update from v0.4.0 to %s',
    (v) => {
      const m: FwManifest = buildManifest(release(v))
      expect(m.files.map((f) => f.recommended ?? m.version)).toEqual(['v0.4.0', v, 'v0.4.0'])
    },
  )
  it('recommends the receiver and left half for wireless diagnostics', () => {
    const m: FwManifest = buildManifest(release('v0.4.6'))
    expect(Object.fromEntries(m.files.map((f) => [f.target, f.recommended ?? m.version]))).toEqual({
      dongle: 'v0.4.6',
      left: 'v0.4.6',
      right: 'v0.4.0',
    })
  })
  it.each(['v0.5.0', 'v0.5.1'])('only updates the left half after v0.4.6 for %s', (version) => {
    const m: FwManifest = buildManifest(release(version))
    expect(Object.fromEntries(m.files.map((f) => [f.target, f.recommended ?? m.version]))).toEqual({
      dongle: 'v0.4.6',
      left: version,
      right: 'v0.4.0',
    })
  })
  it('recommends both halves for battery sampling without a receiver update', () => {
    const m: FwManifest = buildManifest(release('v0.5.2'))
    expect(Object.fromEntries(m.files.map((f) => [f.target, f.recommended ?? m.version]))).toEqual({
      dongle: 'v0.4.6',
      left: 'v0.5.2',
      right: 'v0.5.2',
    })
  })
  it('bundles the public summary only for the matching release', () => {
    const changes = [{ version: 'v0.3.8', zh: '更新左右手', en: 'Update both halves' }]
    const dir = release('v0.3.8', {
      'firmware-release-v0.3.8.json': JSON.stringify({ version: 'v0.3.8', changes }),
    })
    expect(buildManifest(dir).changes).toEqual(changes)
    writeFileSync(
      path.join(dir, 'firmware-release-v0.3.8.json'),
      JSON.stringify({ version: 'v0.3.7', changes }),
    )
    expect(() => buildManifest(dir)).toThrow(/version mismatch/)
  })

  it('strictly verifies and deterministically lists a formal release', () => {
    const dir = release('v0.3.3', {
      'retired-right-v0.3.3.uf2': 'retired right',
      'retired-left-v0.3.3.uf2': 'retired left',
      'axis57-left-v0.3.3.hex': 'not public',
      'notes.txt': 'not public',
    })
    const manifest = buildManifest(dir, { version: 'v0.3.3', date: '2026-12-23' })

    expect(manifest).toEqual({
      version: 'v0.3.3',
      date: '2026-12-23',
      files: [
        {
          target: 'dongle',
          hw: 4,
          name: 'axis57-dongle-v0.3.3.uf2',
          size: 19,
          sha256: sum('axis57-dongle image'),
        },
        {
          target: 'left',
          hw: 16,
          name: 'axis57-left-v0.3.3.uf2',
          size: 17,
          sha256: sum('axis57-left image'),
        },
        {
          target: 'right',
          hw: 17,
          name: 'axis57-right-v0.3.3.uf2',
          size: 18,
          sha256: sum('axis57-right image'),
        },
      ],
    })
  })

  it.each(['v0.3.3-rc1', 'v01.2.3', '0.3.3', 'v1.2', 'latest'])(
    'rejects non-release version %s',
    (version) => {
      const dir = release('v0.3.3')
      expect(() => buildManifest(dir, { version, date: '2026-12-23' })).toThrow(/version/i)
    },
  )

  it('rejects a missing required image', () => {
    const dir = release()
    writeFileSync(
      path.join(dir, 'SHA256SUMS'),
      REQUIRED.slice(0, 2)
        .map((name) => {
          const filename = `${name}-v0.3.3.uf2`
          return `${sum(`${name} image`)}  ${filename}`
        })
        .join('\n') + '\n',
    )
    expect(() => buildManifest(dir, { date: '2026-12-23' })).toThrow(/axis57-right/)
  })

  it('accepts the ./ filenames written by the firmware release script', () => {
    const dir = release()
    const sums = REQUIRED.map((name) => {
      const filename = `${name}-v0.3.3.uf2`
      return `${sum(`${name} image`)}  ./${filename}`
    }).join('\n')
    writeFileSync(path.join(dir, 'SHA256SUMS'), `${sums}\n`)
    expect(buildManifest(dir, { date: '2026-12-23' }).files).toHaveLength(3)
  })

  it('rejects a checksum mismatch', () => {
    const dir = release()
    writeFileSync(path.join(dir, 'axis57-left-v0.3.3.uf2'), 'tampered')
    expect(() => buildManifest(dir, { date: '2026-12-23' })).toThrow(/checksum.*axis57-left/i)
  })

  it('rejects missing, duplicate and unsafe checksum entries', () => {
    const noSums = release()
    writeFileSync(path.join(noSums, 'SHA256SUMS'), '')
    expect(() => buildManifest(noSums, { date: '2026-12-23' })).toThrow(/SHA256SUMS/)

    const duplicate = release()
    const line = `${sum('axis57-left image')}  axis57-left-v0.3.3.uf2`
    writeFileSync(path.join(duplicate, 'SHA256SUMS'), `${line}\n${line}\n`)
    expect(() => buildManifest(duplicate, { date: '2026-12-23' })).toThrow(/duplicate/i)

    const unsafe = release()
    writeFileSync(path.join(unsafe, 'SHA256SUMS'), `${'a'.repeat(64)}  ../secret.uf2\n`)
    expect(() => buildManifest(unsafe, { date: '2026-12-23' })).toThrow(/filename|path/i)
  })

  it('rejects an image with a different version or no data', () => {
    const wrong = release('v0.3.3', { 'axis57-left-v0.3.2.uf2': 'old' })
    expect(() => buildManifest(wrong, { date: '2026-12-23' })).toThrow(/v0\.3\.2/)

    const empty = release('v0.3.3', { 'axis57-left-v0.3.3.uf2': '' })
    expect(() => buildManifest(empty, { date: '2026-12-23' })).toThrow(/empty/i)
  })

  it('rejects an invalid explicit release date', () => {
    const dir = release()
    expect(() => buildManifest(dir, { date: '23/12/2026' })).toThrow(/date/i)
  })
})

describe('firmware manifest client', () => {
  it('loads and picks images by hardware', async () => {
    const manifest: FwManifest = {
      version: 'v0.2.0',
      date: '2026-11-28',
      files: [
        {
          target: 'dongle',
          hw: 4,
          name: 'axis57-dongle-v0.2.0.uf2',
          size: 3,
          sha256: 'a'.repeat(64),
        },
      ],
    }
    expect(await loadManifest(async () => resp(manifest))).toEqual(manifest)
    expect(await loadManifest(async () => resp(null, false))).toBeNull()
    expect(await loadManifest(async () => resp({ version: 1 }))).toBeNull()
    expect(imageFor(manifest, 4)?.name).toBe('axis57-dongle-v0.2.0.uf2')
    expect(imageFor(manifest, 16)).toBeNull()
    for (const mismatch of [{ hw: 17 }, { name: 'axis57-right-v0.2.0.uf2' }, { target: 'left' }]) {
      const mixed = { ...manifest, files: [{ ...manifest.files[0], ...mismatch }] }
      expect(await loadManifest(async () => resp(mixed))).toBeNull()
    }
    await expect(
      loadManifest(async () =>
        resp({
          ...manifest,
          files: [{ ...manifest.files[0], name: '../secret-v0.2.0.uf2' }],
        }),
      ),
    ).resolves.toBeNull()
  })

  it('checks the size and hash of a download', async () => {
    const data = new TextEncoder().encode('abc')
    const file = {
      target: 'dongle' as const,
      hw: 4,
      name: 'a.uf2',
      size: 3,
      sha256: await sha256Hex(data),
    }
    expect(Array.from(await fetchImage(file, async () => resp(data)))).toEqual(Array.from(data))
    await expect(fetchImage({ ...file, sha256: '0'.repeat(64) }, async () => resp(data))).rejects.toThrow(
      'checksum',
    )
    await expect(fetchImage({ ...file, size: 4 }, async () => resp(data))).rejects.toThrow('size')
  })
})
