/**
 * A firmware update, step by step: choose an image, restart the board into
 * its UF2 bootloader, copy the image onto its drive, wait for it to come
 * back. Lives beside the DeviceStore (the dongle disconnects on the way) and
 * survives switching pages.
 */
import { useSyncExternalStore } from 'react'
import { useDeviceStore } from '@/device/context'
import { DeviceError } from '@/device/client'
import type { DeviceStore } from '@/device/store'
import { Link, Target } from '@/protocol/constants'
import { DriveError, memoryDrive, pickDrive, systemPicker, writeImage, type DirectoryPicker } from './drive'
import { fetchImage, type FwFile } from './manifest'
import { familyOfHw, parseUf2, type Uf2Problem } from './uf2'
import { compareVersions } from './version'

export type Step = 'choose' | 'bootloader' | 'copy' | 'writing' | 'verify' | 'done'

export interface Image {
  name: string
  data: Uint8Array
  version: string | null
  source: 'bundled' | 'file'
}

export interface UpdateState {
  open: boolean
  target: number // Target.*
  /** The board's hardware id when known (Hw.*): the image must be for its chip. */
  hw: number | null
  /** Through the dongle (restart + verify), or only the drive copy (old firmware, not connected). */
  connected: boolean
  fromVersion: string | null
  step: Step
  image: Image | null
  imageError: Uf2Problem | 'download' | null
  loading: boolean
  progress: number
  boardId: string | null
  error: string | null // i18n key under firmware.errors
  result: 'ok' | 'unconfirmed' | 'mismatch' | null
  newVersion: string | null
}

const CLOSED: UpdateState = {
  open: false,
  target: Target.DONGLE,
  hw: null,
  connected: false,
  fromVersion: null,
  step: 'choose',
  image: null,
  imageError: null,
  loading: false,
  progress: 0,
  boardId: null,
  error: null,
  result: null,
  newVersion: null,
}

/** Waiting for the board to come back after the copy. */
export const VERIFY_TIMEOUT_MS = 60_000
/** Waiting for the board to leave (enter its bootloader). */
const LEAVE_TIMEOUT_MS = 8_000

export class FirmwareUpdater {
  private state: UpdateState = CLOSED
  private listeners = new Set<() => void>()
  private readonly store: DeviceStore
  private stopWatch: (() => void) | null = null
  /** Tests / demo can replace the system picker. */
  picker: () => DirectoryPicker | null = () =>
    this.store.getSnapshot().demo || this.store.mock
      ? async () =>
          memoryDrive((d) => {
            this.store.mock?.flash(this.state.target, this.state.image?.version ?? null)
            if (this.state.target === Target.DONGLE) setTimeout(() => void this.store.demoBoot(), 800)
            void d
          })
      : systemPicker()

  constructor(store: DeviceStore) {
    this.store = store
  }

  subscribe = (cb: () => void) => {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }
  getSnapshot = () => this.state

  private set(patch: Partial<UpdateState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((cb) => cb())
  }

  /** Start an update of @p target (from the Firmware page). */
  begin(
    target: number,
    opts: { connected: boolean; fromVersion: string | null; image?: FwFile; hw?: number },
  ) {
    this.unwatch()
    this.set({
      ...CLOSED,
      open: true,
      target,
      hw: opts.hw || null,
      connected: opts.connected,
      fromVersion: opts.fromVersion,
    })
    if (opts.image) void this.useBundled(opts.image)
  }

  close() {
    this.unwatch()
    if (this.store.mock) this.store.mock.holdBootloader = false
    this.set(CLOSED)
  }

  /** Back to the overview after a finished or abandoned update. */
  get busy() {
    const s = this.state.step
    return this.state.open && (s === 'writing' || s === 'verify')
  }

  // ---- step 1: image -----------------------------------------------------------------

  async useBundled(f: FwFile) {
    this.set({ loading: true, imageError: null, image: null })
    try {
      const data = await fetchImage(f)
      this.setImage({
        name: f.name,
        data,
        version: /-(v[^-].*)\.uf2$/.exec(f.name)?.[1] ?? null,
        source: 'bundled',
      })
    } catch {
      this.set({ imageError: 'download' })
    } finally {
      this.set({ loading: false })
    }
  }

  async useFile(file: File) {
    this.set({ loading: true, imageError: null, image: null })
    try {
      const data = new Uint8Array(await file.arrayBuffer())
      this.setImage({
        name: file.name,
        data,
        version: /-(v\d[^/]*?)\.uf2$/i.exec(file.name)?.[1] ?? null,
        source: 'file',
      })
    } finally {
      this.set({ loading: false })
    }
  }

  setImage(img: Image) {
    const hw = this.state.hw
    const r = parseUf2(img.data, hw ? familyOfHw(hw) : undefined)
    if (!r.ok) {
      this.set({ image: null, imageError: r.problem })
      return
    }
    this.set({ image: img, imageError: null })
  }

  next() {
    if (this.state.step === 'choose' && this.state.image) this.set({ step: 'bootloader', error: null })
  }

  back() {
    const order: Step[] = ['choose', 'bootloader', 'copy']
    const i = order.indexOf(this.state.step)
    if (i > 0) this.set({ step: order[i - 1], error: null })
  }

  // ---- step 2: bootloader ------------------------------------------------------------

  /** Ask the dongle to restart the board into its bootloader, then wait until it is gone. */
  async enterBootloader() {
    const { target } = this.state
    this.set({ loading: true, error: null })
    if (this.store.mock) this.store.mock.holdBootloader = target === Target.DONGLE
    try {
      await this.store.device.request('BOOTLOADER', { target })
    } catch (e) {
      this.set({
        loading: false,
        error: e instanceof DeviceError && e.status === 'OFFLINE' ? 'offline' : 'bootloader',
      })
      return
    }
    const gone = await this.waitFor(() => !this.boardOnline(), LEAVE_TIMEOUT_MS)
    this.set({ loading: false, step: 'copy', error: gone ? null : 'stillThere' })
  }

  /** The user restarted it by hand (reset button, ADJ key). */
  skipBootloader() {
    this.set({ step: 'copy', error: null })
  }

  // ---- step 3: copy -------------------------------------------------------------------

  get canWriteDrive() {
    return this.picker() !== null
  }

  async copyToDrive() {
    const picker = this.picker()
    const img = this.state.image
    if (!picker || !img) return
    this.set({ error: null })
    let picked
    try {
      picked = await pickDrive(picker)
    } catch (e) {
      const p = e instanceof DriveError ? e.problem : 'other'
      if (p !== 'cancelled') this.set({ error: p === 'notUf2' ? 'notUf2' : 'pick' })
      return
    }
    this.set({ step: 'writing', progress: 0, boardId: picked.boardId })
    let res: 'ok' | 'unconfirmed'
    try {
      res = await writeImage(picked.drive, img.data, (f) => this.set({ progress: f }))
    } catch (e) {
      this.set({
        step: 'copy',
        error: e instanceof DriveError && e.problem === 'readOnly' ? 'readOnly' : 'write',
      })
      return
    }
    this.set({ progress: 1 })
    void this.verify(res)
  }

  /** The user copied the file by hand (download + drag). */
  copiedByHand() {
    void this.verify('unconfirmed')
  }

  // ---- step 4: verify -------------------------------------------------------------------

  private boardOnline(): boolean {
    const s = this.store.getSnapshot()
    if (s.conn !== 'connected') return false
    if (this.state.target === Target.DONGLE) return true
    return s.status?.half[this.state.target - 1].link === Link.UP
  }

  private boardVersion(): string | null {
    const info = this.store.getSnapshot().info[this.state.target]
    return info?.present ? info.version : null
  }

  private async verify(written: 'ok' | 'unconfirmed') {
    if (!this.state.connected) {
      this.set({ step: 'done', result: written === 'ok' ? 'ok' : 'unconfirmed' })
      return
    }
    this.set({ step: 'verify' })
    const want = this.state.image?.version ?? null
    const back = await this.waitFor(() => {
      if (!this.boardOnline()) return false
      const v = this.boardVersion()
      return !want || (v !== null && compareVersions(v, want) === 0) || v === want
    }, VERIFY_TIMEOUT_MS)
    const v = this.boardVersion()
    if (back) this.set({ step: 'done', result: 'ok', newVersion: v })
    else if (this.boardOnline()) this.set({ step: 'done', result: 'mismatch', newVersion: v })
    else this.set({ step: 'done', result: 'unconfirmed', newVersion: null })
  }

  /** Resolves true once @p cond holds (checked on every store change), false after @p ms. */
  private waitFor(cond: () => boolean, ms: number): Promise<boolean> {
    this.unwatch()
    return new Promise((resolve) => {
      if (cond()) return resolve(true)
      let done = false
      const finish = (v: boolean) => {
        if (done) return
        done = true
        clearTimeout(t)
        off()
        this.stopWatch = null
        resolve(v)
      }
      const off = this.store.subscribe(() => cond() && finish(true))
      const t = setTimeout(() => finish(false), ms)
      this.stopWatch = () => finish(false)
    })
  }

  private unwatch() {
    this.stopWatch?.()
    this.stopWatch = null
  }
}

const updaters = new WeakMap<DeviceStore, FirmwareUpdater>()

export function firmwareUpdater(store: DeviceStore): FirmwareUpdater {
  let u = updaters.get(store)
  if (!u) {
    u = new FirmwareUpdater(store)
    updaters.set(store, u)
  }
  return u
}

export function useFirmwareUpdater(): [UpdateState, FirmwareUpdater] {
  const u = firmwareUpdater(useDeviceStore())
  return [useSyncExternalStore(u.subscribe, u.getSnapshot), u]
}
