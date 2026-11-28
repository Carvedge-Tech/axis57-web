/**
 * Keymap editing session: the keymap on the device, the draft, undo / redo,
 * save. One per DeviceStore, so a draft survives switching pages; it is
 * dropped when the dongle disconnects.
 */
import { useSyncExternalStore } from 'react'
import { useDeviceStore } from '@/device/context'
import { DeviceError } from '@/device/client'
import type { DeviceStore } from '@/device/store'
import type { Binding } from '@/protocol/codec'
import { KM_MAX } from '@/protocol/constants'
import { changes, cloneKeymap, setBinding, writePlan, type KeyRef, type Keymap } from './keymap-model'
import { LAYERS } from '@/data/layout'

export interface EditorState {
  status: 'idle' | 'loading' | 'ready' | 'error'
  device: Keymap | null
  draft: Keymap | null
  undo: Keymap[]
  redo: Keymap[]
  saving: boolean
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
  rejected: null,
  loadError: null,
}

const UNDO_MAX = 100

export class KeymapEditor {
  private state: EditorState = IDLE
  private listeners = new Set<() => void>()
  private readonly store: DeviceStore

  constructor(store: DeviceStore) {
    this.store = store
    let prev = store.getSnapshot().conn
    store.subscribe(() => {
      const conn = store.getSnapshot().conn
      if (conn !== prev && conn !== 'connected') this.set(IDLE)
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
    this.listeners.forEach((cb) => cb())
  }

  /** Read the keymap from the dongle (keeps a draft unless @p force). */
  async load(force = false) {
    if (this.state.status === 'loading') return
    if (this.state.status === 'ready' && !force) return
    this.set({ status: 'loading', loadError: null })
    try {
      const map: Keymap = []
      for (let layer = 0; layer < LAYERS; layer++) {
        const l: Binding[] = []
        for (let start = 0; start < 60; start += KM_MAX) {
          const r = await this.store.device.request('KEYMAP_READ', {
            layer,
            start,
            count: Math.min(KM_MAX, 60 - start),
          })
          l.push(...r.bindings)
        }
        map.push(l)
      }
      this.set({ status: 'ready', device: map, draft: cloneKeymap(map), undo: [], redo: [], rejected: null })
    } catch (e) {
      this.set({
        status: 'error',
        loadError: e instanceof DeviceError ? e : new DeviceError('KEYMAP_READ', 'TIMEOUT'),
      })
    }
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
  async save() {
    const { device, draft } = this.state
    if (!device || !draft || this.state.saving) return
    const plan = writePlan(device, draft)
    if (!plan.length) return
    this.set({ saving: true, rejected: null })
    const dev = this.store.device
    try {
      for (const c of plan) await dev.request('KEYMAP_WRITE', c)
      await dev.request('KEYMAP_COMMIT', {})
      this.set({ device: cloneKeymap(draft), undo: [], redo: [] })
    } catch (e) {
      // drop the dongle's staging copy: nothing half-written stays
      await dev.request('KEYMAP_DISCARD', {}).catch(() => {})
      if (e instanceof DeviceError && e.location && (e.status === 'LOCKED' || e.status === 'BAD_ARG'))
        this.set({ rejected: { ...e.location, reason: e.status } })
      throw e
    } finally {
      this.set({ saving: false })
    }
  }

  /** Default keymap on the keyboard (settings kept), then reload. */
  async resetDefault() {
    await this.store.device.request('KEYMAP_RESET', {})
    await this.load(true)
  }
}

export const dirtyCount = (s: EditorState) => (s.device && s.draft ? changes(s.device, s.draft).length : 0)

const editors = new WeakMap<DeviceStore, KeymapEditor>()

export function keymapEditor(store: DeviceStore): KeymapEditor {
  let e = editors.get(store)
  if (!e) {
    e = new KeymapEditor(store)
    editors.set(store, e)
  }
  return e
}

export function useKeymapEditor(): [EditorState, KeymapEditor] {
  const editor = keymapEditor(useDeviceStore())
  return [useSyncExternalStore(editor.subscribe, editor.getSnapshot), editor]
}
