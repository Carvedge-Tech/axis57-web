/**
 * Keymap editing session: the keymap on the device, the draft, undo / redo,
 * save. One per DeviceStore. Reapply local edits only after reading the device.
 */
import { useSyncExternalStore } from 'react'
import { useDeviceStore } from '@/device/context'
import { DeviceError } from '@/device/client'
import type { DeviceStore } from '@/device/store'
import type { Binding } from '@/protocol/codec'
import { KM_MAX, StatusFlag } from '@/protocol/constants'
import { changes, cloneKeymap, setBinding, writePlan, type KeyRef, type Keymap } from './keymap-model'
import { DraftCache, draftKey } from './drafts'
import { LAYERS } from '@/data/layout'

export interface EditorState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  device: Keymap | null
  draft: Keymap | null
  undo: Keymap[]
  redo: Keymap[]
  saving: boolean
  conflict: Keymap | null
  /** Binding the keyboard refused on the last save. */
  rejected: (KeyRef & { reason: 'LOCKED' | 'BAD_ARG' }) | null
  loadError: DeviceError | null
}

const IDLE: EditorState = {
  status: 'idle',
  device: null,
  draft: null,
  undo: [],
  redo: [],
  saving: false,
  conflict: null,
  rejected: null,
  loadError: null,
}

const UNDO_MAX = 100

// Firmware has one shared keymap staging area. Never commit or discard a batch
// that another page (or a previous connection) started.
export class StagedKeymap extends DeviceError {
  constructor() {
    super('KEYMAP_WRITE', 'BUSY')
  }
}

export class KeymapEditor {
  private readonly cache = new DraftCache()
  private key: string | null = null
  private generation = 0
  private state: EditorState = IDLE
  private listeners = new Set<() => void>()
  private readonly store: DeviceStore

  private readonly bank: number
  constructor(store: DeviceStore, mac = false) {
    this.bank = mac ? 128 : 0
    this.store = store
    let prev = store.getSnapshot().conn
    store.subscribe(() => {
      const conn = store.getSnapshot().conn
      if (conn !== prev && conn !== 'connected') {
        this.generation++
        this.key = null
        this.set(IDLE)
      }
      if (conn === 'connected' && this.state.status === 'ready' && this.owner() !== this.key) {
        this.generation++
        this.key = null
        this.set(IDLE)
      }
      prev = conn
    })
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }
  getSnapshot = () => this.state

  private set(patch: Partial<EditorState>) {
    this.state = { ...this.state, ...patch }
    const { device, draft, conflict } = this.state
    if (device && draft && !conflict && (patch.device || patch.draft))
      this.cache.save(this.key, device, draft)
    this.listeners.forEach((cb) => cb())
  }

  /** Read the keymap from the dongle (keeps a draft unless @p force). */
  private owner() {
    const id = draftKey(this.store.getSnapshot())
    return id && this.bank ? id + ':mac' : id
  }

  async load(force = false, keepDraftOnFailure = false) {
    if (this.state.status === 'loading' || this.state.saving) return
    if (this.state.status === 'ready' && !force) return
    const generation = ++this.generation
    this.set({ status: 'loading', loadError: null })
    try {
      const client = this.store.device
      const owner = this.owner()
      const map: Keymap = []
      for (let layer = 0; layer < LAYERS; layer++) {
        const l: Binding[] = []
        for (let start = 0; start < 60; start += KM_MAX) {
          const r = await client.request('KEYMAP_READ', {
            layer: layer | this.bank,
            start,
            count: Math.min(KM_MAX, 60 - start),
          })
          if (generation !== this.generation) return
          if (
            r.layer !== (layer | this.bank) ||
            r.start !== start ||
            r.count !== Math.min(KM_MAX, 60 - start) ||
            r.bindings.length !== r.count
          )
            throw new DeviceError('KEYMAP_READ', 'BAD_ARG')
          l.push(...r.bindings)
        }
        map.push(l)
      }
      if (owner !== this.owner()) throw new DeviceError('KEYMAP_READ', 'CLOSED')
      // Older controllers still report the inert dongle Boot binding on L3.
      const retired = map[3][31]
      if (retired.type === 10 && retired.p1 === 3 && retired.p2 === 1) map[3][31] = { type: 0, p1: 0, p2: 0 }
      this.key = owner
      const restored = force ? null : this.cache.restore(owner, map)
      this.set({
        status: 'ready',
        device: map,
        draft: restored && !restored.conflict ? restored.draft : cloneKeymap(map),
        conflict: restored?.conflict ? restored.draft : null,
        undo: [],
        redo: [],
        rejected: null,
      })
    } catch (e) {
      if (generation !== this.generation) return
      this.set({
        status: keepDraftOnFailure && this.state.draft && this.key === this.owner() ? 'ready' : 'error',
        loadError: e instanceof DeviceError ? e : new DeviceError('KEYMAP_READ', 'TIMEOUT'),
      })
    }
  }

  /** Replace the current bank only after all four layers have arrived. */
  async reread() {
    if (this.state.status !== 'ready' || this.state.saving || this.state.conflict) return false
    await this.load(true, true)
    if (this.state.loadError) throw this.state.loadError
    return this.state.status === 'ready'
  }

  resolveConflict(restore: boolean) {
    const { conflict, device } = this.state
    if (conflict && device) this.set({ draft: restore ? conflict : cloneKeymap(device), conflict: null })
  }

  edit(layer: number, pos: number, b: Binding) {
    const { draft, undo } = this.state
    if (!draft) return
    this.set({
      draft: setBinding(draft, layer, pos, b),
      undo: [...undo.slice(-UNDO_MAX + 1), draft],
      redo: [],
      rejected: null,
    })
  }

  /** Replace the whole draft (import), undoable. */
  replace(next: Keymap) {
    const { draft, undo } = this.state
    if (!draft) return
    this.set({ draft: next, undo: [...undo.slice(-UNDO_MAX + 1), draft], redo: [], rejected: null })
  }

  undoEdit() {
    const { draft, undo, redo } = this.state
    if (!draft || !undo.length) return
    this.set({ draft: undo[undo.length - 1], undo: undo.slice(0, -1), redo: [...redo, draft] })
  }

  redoEdit() {
    const { draft, undo, redo } = this.state
    if (!draft || !redo.length) return
    this.set({ draft: redo[redo.length - 1], redo: redo.slice(0, -1), undo: [...undo, draft] })
  }

  discard() {
    const { device } = this.state
    if (!device) return
    this.set({ draft: cloneKeymap(device), undo: [], redo: [], rejected: null })
  }

  /** Write the changes and commit. Throws DeviceError (rejected binding in state). */
  async save(replacement?: Keymap) {
    // A restore must never put partial imports in the user's persisted edit history.
    if (replacement && dirtyCount(this.state)) return false
    const { device } = this.state
    const draft = replacement ?? this.state.draft
    if (this.state.status !== 'ready' || !device || !draft || this.state.saving || this.state.conflict)
      return false
    const plan = writePlan(device, draft)
    if (!plan.length) return false
    const generation = this.generation
    if (this.key !== this.owner()) throw new DeviceError('KEYMAP_WRITE', 'CLOSED')
    let writing = false
    this.set({ saving: true, rejected: null })
    const dev = this.store.device
    try {
      const status = await dev.request('GET_STATUS', {})
      if (status.flags & StatusFlag.KM_DIRTY) throw new StagedKeymap()
      for (const c of plan) {
        if (generation !== this.generation) throw new DeviceError('KEYMAP_WRITE', 'CLOSED')
        writing = true
        await dev.request('KEYMAP_WRITE', { ...c, layer: c.layer | this.bank })
      }
      if (generation !== this.generation) throw new DeviceError('KEYMAP_COMMIT', 'CLOSED')
      const { cfg_crc } = await dev.request('KEYMAP_COMMIT', {})
      writing = false
      await this.store.confirmSave(dev, cfg_crc)
      if (generation !== this.generation) return false
      this.set({ device: cloneKeymap(draft), ...(replacement && { draft: replacement }), undo: [], redo: [] })
      return true
    } catch (e) {
      // drop the dongle's staging copy: nothing half-written stays
      if (writing && generation === this.generation) await dev.request('KEYMAP_DISCARD', {}).catch(() => {})
      if (generation !== this.generation) throw e
      if (e instanceof DeviceError && e.location && (e.status === 'LOCKED' || e.status === 'BAD_ARG'))
        this.set({ rejected: { ...e.location, reason: e.status } })
      throw e
    } finally {
      if (generation === this.generation) this.set({ saving: false })
    }
  }

  /** Default keymap on the keyboard (settings kept), then reload. */
  async resetDefault() {
    const dev = this.store.device
    const { cfg_crc } = await dev.request(this.bank ? 'MAC_RESET' : 'KEYMAP_RESET', {})
    await this.store.confirmSave(dev, cfg_crc)
    await this.load(true)
  }
}

export const dirtyCount = (s: EditorState) => (s.device && s.draft ? changes(s.device, s.draft).length : 0)

const macEditors = new WeakMap<DeviceStore, KeymapEditor>()
const pcEditors = new WeakMap<DeviceStore, KeymapEditor>()

export function keymapEditor(store: DeviceStore, mac = false): KeymapEditor {
  const editors = mac ? macEditors : pcEditors
  let e = editors.get(store)
  if (!e) {
    e = new KeymapEditor(store, mac)
    editors.set(store, e)
  }
  return e
}

export function useKeymapEditor(mac = false): [EditorState, KeymapEditor] {
  const editor = keymapEditor(useDeviceStore(), mac)
  return [useSyncExternalStore(editor.subscribe, editor.getSnapshot), editor]
}
