// Copy the protocol test vectors from the firmware repo (source of truth).
// Usage: node scripts/sync-vectors.mjs [path/to/axis57-fw]
import { copyFileSync } from 'node:fs'
import path from 'node:path'

const fw = process.argv[2] ?? process.env.AXIS57_FW ?? path.resolve(import.meta.dirname, '../../axis57-fw')
const src = path.join(fw, 'docs/cfg_vectors.json')
const dst = path.resolve(import.meta.dirname, '../src/protocol/__fixtures__/cfg_vectors.json')
copyFileSync(src, dst)
console.log(`copied ${src} -> ${dst}`)
