// node scripts/check-locales.mjs : missing keys / placeholders per locale (also run by the tests)
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
const dir = path.resolve(import.meta.dirname, '../src/i18n/locales')
const flat = (o, p = '') =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [[p + k, v]]))
const base = (k) => k.replace(/_(zero|one|two|few|many|other)$/, '')
const ph = (s) =>
  [...s.matchAll(/\{\{(\w+)\}\}/g)]
    .map((m) => m[1])
    .sort()
    .join(',')
const en = new Map(
  flat(JSON.parse(readFileSync(path.join(dir, 'en.json'), 'utf8'))).map(([k, v]) => [base(k), v]),
)
let bad = 0
for (const f of readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'en.json')) {
  const loc = flat(JSON.parse(readFileSync(path.join(dir, f), 'utf8')))
  const have = new Map(loc.map(([k, v]) => [base(k), v]))
  const missing = [...en.keys()].filter((k) => !have.has(k))
  const extra = [...have.keys()].filter((k) => !en.has(k))
  const phs = loc
    .filter(
      ([k, v]) => en.has(base(k)) && ph(v).replace('count', '') !== ph(en.get(base(k))).replace('count', ''),
    )
    .map(([k]) => k)
  if (missing.length || extra.length || phs.length) {
    bad++
    console.log(f, { missing, extra, placeholders: phs })
  }
}
process.exit(bad ? 1 : 0)
