// node scripts/assistant-manifest.mjs DIR 0.3.0 'Release notes'
// DIR must contain all three release assets and the matching public SHA256SUMS.
import { createHash } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export function assistantManifest(previous, dir, version, notes) {
  if (!/^\d+\.\d+\.\d+$/.test(version) || !notes?.trim()) throw new Error('expected X.Y.Z and notes')
  const files = {
    'linux-amd64': 'axis57-mic_' + version + '-1_amd64.deb',
    'windows-x64': 'axis57-mic-Setup.exe',
    'macos-universal': 'axis57-mic-macos-universal.pkg',
  }
  const sums = new Map()
  for (const line of readFileSync(join(dir, 'SHA256SUMS'), 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    const match = /^([\da-f]{64}) [ *](?:\.\/)?(.+)$/i.exec(line)
    if (!match || sums.has(match[2])) throw new Error('invalid SHA256SUMS')
    sums.set(match[2], match[1].toLowerCase())
  }
  const result = {}
  for (const [arch, file] of Object.entries(files)) {
    const data = readFileSync(join(dir, file))
    const sha256 = createHash('sha256').update(data).digest('hex')
    if (!data.length || sums.get(file) !== sha256 || !previous[arch]?.minimum)
      throw new Error('invalid release artifact or metadata for ' + file)
    result[arch] = { ...previous[arch], version, file, notes, sha256, size: data.length }
  }
  return result
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const path = fileURLToPath(new URL('../src/data/assistant.json', import.meta.url))
  const next = assistantManifest(JSON.parse(readFileSync(path, 'utf8')), ...process.argv.slice(2))
  const temp = path + '.' + process.pid + '.tmp'
  writeFileSync(temp, JSON.stringify(next, null, 2) + '\n', { flag: 'wx' })
  renameSync(temp, path)
}
