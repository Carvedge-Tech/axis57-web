import type { DeviceStore } from '@/device/store'
import { parseDiagnostics } from '@/device/diagnostics'
import { settingValid, type SettingValues } from '@/protocol/settings'
import { dirtyCount, keymapEditor } from './editor'
import { exportKeymap, importKeymap, type Keymap } from './keymap-model'
import { draftKey } from './drafts'

const format = 'axis57-backup'
export class DraftPending extends Error {}

// Read only portable settings. Pairing, identity and wireless host assignments stay local.
export async function readBackup(store: DeviceStore) {
  const client = store.device
  const owner = draftKey(store.getSnapshot())
  const editors = [keymapEditor(store), keymapEditor(store, true)]
  function check() {
    if (!owner || owner !== draftKey(store.getSnapshot()) || client !== store.device)
      throw Error('Disconnected')
    for (const ed of editors) {
      const s = ed.getSnapshot()
      if (s.conflict || s.saving || dirtyCount(s) || s.status === 'loading') throw new DraftPending()
    }
  }
  const maps: Keymap[] = []
  for (const ed of editors) {
    check()
    if (ed.getSnapshot().status === 'ready') {
      if (!(await ed.reread())) throw Error('Read interrupted')
    } else await ed.load()
    check()
    const s = ed.getSnapshot()
    if (s.status !== 'ready' || !s.device) throw Error('Read failed')
    maps.push(s.device)
  }
  const { settings } = await client.request('GET_SETTINGS', {})
  const values: SettingValues = Object.fromEntries(settings.map((s) => [s.id, s.value]))
  const policy = parseDiagnostics(await client.request('GET_DIAGNOSTICS', {})).policy
  check()
  const text = JSON.stringify({
    format,
    version: 1,
    pc: JSON.parse(exportKeymap(maps[0])),
    mac: JSON.parse(exportKeymap(maps[1])),
    settings: values,
    policy,
  })
  function plan(input: string) {
    const o = JSON.parse(input)
    if (
      o?.format !== format ||
      o.version !== 1 ||
      !o.settings ||
      Array.isArray(o.settings) ||
      ![0, 1, 2].includes(o.policy) ||
      Object.keys(o.settings).length !== settings.length
    )
      throw Error('Invalid backup')
    const writes = settings.filter(({ id, value }) => {
      if (!settingValid(id, o.settings[id])) throw Error('Invalid setting')
      return o.settings[id] !== value
    })
    const banks = [o.pc, o.mac].map((bank, i) => {
      const r = importKeymap(JSON.stringify(bank), maps[i])
      if (!r.ok || r.skipped) throw Error('Invalid keymap')
      return r
    })
    return {
      counts: {
        pc: banks[0].applied,
        mac: banks[1].applied,
        settings: writes.length + Number(o.policy !== policy),
      },
      async apply() {
        check()
        for (const [i, ed] of editors.entries()) {
          check()
          if (ed.getSnapshot().device !== maps[i]) throw Error('Device changed')
          if (!banks[i].applied) continue
          ed.replace(banks[i].keymap)
          if (!(await ed.save())) throw Error('Write interrupted')
        }
        for (const { id } of writes) {
          check()
          const value = o.settings[id]
          if ((await client.request('SET_SETTING', { id, value })).value !== value)
            throw Error('Setting refused')
        }
        if (o.policy !== policy) {
          check()
          await client.request('SET_RADIO_POLICY', { policy: o.policy })
        }
        await store.confirmSave(client)
        check()
        const verified = (await readBackup(store)).plan(input).counts
        if (verified.pc || verified.mac || verified.settings) throw Error('Verification failed')
      },
    }
  }
  plan(text)
  return { text, plan }
}
