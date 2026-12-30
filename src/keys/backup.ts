import type { DeviceStore } from '@/device/store'
import { DeviceError } from '@/device/client'
import { parseDiagnostics } from '@/device/diagnostics'
import { settingValid, type SettingValues } from '@/protocol/settings'
import { dirtyCount, keymapEditor, StagedKeymap } from './editor'
import { exportKeymap, importKeymap, type Keymap } from './keymap-model'
import { Link, StatusFlag, Target } from '@/protocol/constants'
import { recoveryFor } from './recovery'
import { draftKey } from './drafts'

const format = 'axis57-backup'
export class DraftPending extends Error {}
export class RestoreChanged extends Error {}

const restoring = new WeakSet<DeviceStore>()

// Read only portable settings. Pairing, identity and wireless host assignments stay local.
export async function readBackup(store: DeviceStore) {
  const client = store.device
  const recovery = recoveryFor(store)
  if (!recovery) throw new RestoreChanged()
  const { owner, pending, save } = recovery
  const editors = [keymapEditor(store), keymapEditor(store, true)]
  function check() {
    const state = store.getSnapshot()
    if (
      owner !== draftKey(state) ||
      state.conn !== 'connected' ||
      client !== store.device ||
      state.status?.half[0].link !== Link.UP
    )
      throw new RestoreChanged()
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
  if (settings.length === 0 || Object.keys(values).length !== settings.length) throw Error('Invalid settings')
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
      typeof o.settings !== 'object' ||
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
      async apply(): Promise<void> {
        if (restoring.has(store)) throw new RestoreChanged()
        restoring.add(store)
        let started = false
        try {
          // The confirmation dialog may have been open while another tab made edits.
          check()
          if ((await readBackup(store)).text !== text) throw new RestoreChanged()
          check()
          await store.confirmSave(client)
          const info = await client.request('GET_INFO', { target: Target.LEFT })
          check()
          if (store.getSnapshot().status!.flags & StatusFlag.KM_DIRTY) throw new StagedKeymap()
          if (
            !info.present ||
            info.device_id !== store.getSnapshot().info[Target.LEFT]?.device_id ||
            recoveryFor(store)?.pending !== pending ||
            (pending && input !== pending.target && input !== pending.original)
          )
            throw new RestoreChanged()

          // Firmware commits each bank independently. Preserve both endpoints across
          // failed retries, including failures while reverting to the original.
          if (!pending) save({ original: text, target: input })
          started = true
          for (const [i, ed] of editors.entries()) {
            check()
            if (banks[i].applied && !(await ed.save(banks[i].keymap))) throw Error('Write interrupted')
          }
          for (const { id } of writes) {
            check()
            const value = o.settings[id]
            const reply = await client.request('SET_SETTING', { id, value })
            if (reply.id !== id || reply.value !== value) throw Error('Setting refused')
          }
          if (o.policy !== policy) {
            check()
            await client.request('SET_RADIO_POLICY', { policy: o.policy })
          }
          await store.confirmSave(client)
          check()
          const verified = (await readBackup(store)).plan(input).counts
          check()
          if (verified.pc || verified.mac || verified.settings) throw Error('Verification failed')
          save(null)
        } catch (error) {
          // A commit can succeed even if its response was lost. Show actual keys on return.
          if (
            started &&
            store.getSnapshot().conn === 'connected' &&
            store.device === client &&
            owner === draftKey(store.getSnapshot())
          )
            await readBackup(store).catch(() => {})
          // Do not label an interrupted write as a preflight rejection.
          if (started && error instanceof RestoreChanged) throw new DeviceError('GET_STATUS', 'CLOSED')
          throw error
        } finally {
          restoring.delete(store)
        }
      },
    }
  }
  plan(text)
  return { text, plan }
}
