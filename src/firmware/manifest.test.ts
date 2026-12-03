/// <reference types="node" />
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

describe('firmware manifest', () => {
  it('is built from a release directory', () => {
    const d = path.join(mkdtempSync(path.join(tmpdir(), 'fw-')), 'v0.2.0')
    mkdirSync(d)
    writeFileSync(path.join(d, 'axis57-dongle-v0.2.0.uf2'), 'abc')
    writeFileSync(path.join(d, 'axis57-dongle833-v0.2.0.uf2'), 'y')
    writeFileSync(path.join(d, 'axis57-left-v0.2.0.uf2'), 'x')
    writeFileSync(path.join(d, 'pca10059-dongle-v0.2.0.hex'), 'hex only') // not a UF2
    writeFileSync(path.join(d, 'axis57-right-v0.1.0.uf2'), 'old') // other version
    const m = buildManifest(d)
    expect(m.version).toBe('v0.2.0')
    expect(m.files.map((f: { name: string; hw: number }) => [f.name, f.hw])).toEqual([
      ['axis57-dongle-v0.2.0.uf2', 1],
      ['axis57-dongle833-v0.2.0.uf2', 4],
      ['axis57-left-v0.2.0.uf2', 16],
    ])
    expect(m.files[0].sha256).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('loads and picks images by hardware', async () => {
    const m: FwManifest = {
      version: 'v0.2.0',
      date: '2026-11-28',
      files: [{ target: 'dongle', hw: 1, name: 'a.uf2', size: 3, sha256: 'a'.repeat(64) }],
    }
    expect(await loadManifest(async () => resp(m))).toEqual(m)
    expect(await loadManifest(async () => resp(null, false))).toBeNull()
    expect(await loadManifest(async () => resp({ version: 1 }))).toBeNull()
    expect(imageFor(m, 1)?.name).toBe('a.uf2')
    expect(imageFor(m, 16)).toBeNull()
  })

  it('checks the hash of a download', async () => {
    const data = new TextEncoder().encode('abc')
    const f = { target: 'dongle' as const, hw: 1, name: 'a.uf2', size: 3, sha256: await sha256Hex(data) }
    expect(Array.from(await fetchImage(f, async () => resp(data)))).toEqual(Array.from(data))
    await expect(fetchImage({ ...f, sha256: '0'.repeat(64) }, async () => resp(data))).rejects.toThrow(
      'checksum',
    )
  })
})
