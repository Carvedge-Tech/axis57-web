/// <reference types="node" />
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
// @ts-expect-error -- plain JS build script
import { assistantManifest } from '../../scripts/assistant-manifest.mjs'
import previous from './assistant.json'

it('changes the assistant links only with all three matching downloads', () => {
  const dir = mkdtempSync(join(tmpdir(), 'axis57-app-'))
  try {
    const names = ['axis57-mic_0.3.0-1_amd64.deb', 'axis57-mic-Setup.exe', 'axis57-mic-macos-universal.pkg']
    const hashes = names.map((name) => {
      writeFileSync(join(dir, name), name)
      return createHash('sha256').update(name).digest('hex') + '  ' + name
    })
    const build = () => assistantManifest(previous, dir, '0.3.0', 'Battery and input statistics')
    writeFileSync(join(dir, 'SHA256SUMS'), hashes.slice(1).join('\n'))
    expect(build).toThrow(/invalid release/)
    writeFileSync(join(dir, 'SHA256SUMS'), hashes.join('\n'))
    const next = build()
    expect(Object.values(next as typeof previous).map((item) => item.file)).toEqual(names)
    expect(next['windows-x64'].version).toBe('0.3.0')
    expect(next['linux-amd64'].minimum).toBe(previous['linux-amd64'].minimum)
    writeFileSync(join(dir, names[2]), 'damaged')
    expect(build).toThrow(/invalid release/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
