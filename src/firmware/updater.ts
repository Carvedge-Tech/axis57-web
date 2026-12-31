/**
 * A firmware update, step by step: choose an image, restart the board into
 * its UF2 bootloader, copy the image onto its drive, wait for it to come
 * back. Lives beside the DeviceStore (the dongle disconnects on the way) and
 * survives switching pages.
 */
import { useSyncExternalStore } from 'react'
import { useDeviceStore } from '@/device/context'
import { DeviceError, type DeviceClient } from '@/device/client'
import { usbTarget, type DeviceStore } from '@/device/store'
import { Hw, Link, Target } from '@/protocol/constants'
import { DriveError, memoryDrive, pickDrive, systemPicker, writeImage, type DirectoryPicker } from './drive'
import { fetchImage, sha256Hex, TARGET_OF_ID, type FwFile } from './manifest'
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
  imageError: Uf2Problem | 'role' | 'download' | null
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
const DISCONNECT_GRACE_MS = 1200

export class FirmwareUpdater {
  private revision = 0
  private session: DeviceClient | null = null
  private unpin: (() => void) | undefined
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
    this.revision++
    this.unwatch()
    this.unpin?.()
    this.session = opts.connected && this.store.getSnapshot().conn === 'connected' ? this.store.device : null
    this.unpin = this.session ? this.store.pinUsb(target) : undefined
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
    this.revision++
    this.unwatch()
    this.unpin?.()
    this.unpin = undefined
    this.session = null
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
    const revision = ++this.revision
    this.set({ loading: true, imageError: null, image: null })
    try {
      if (
        f.target !== TARGET_OF_ID[this.state.target] ||
        f.hw !== [Hw.DONGLE, Hw.LEFT, Hw.RIGHT][this.state.target]
      ) {
        this.set({ imageError: 'role' })
        return
      }
      const data = await fetchImage(f)
      if (revision === this.revision)
        this.setImage({
          name: f.name,
          data,
          version: /-(v[^-].*)\.uf2$/.exec(f.name)?.[1] ?? null,
          source: 'bundled',
        })
    } catch {
      if (revision === this.revision) this.set({ imageError: 'download' })
    } finally {
      if (revision === this.revision) this.set({ loading: false })
    }
  }

  async useFile(file: File, files: FwFile[] = []) {
    const revision = ++this.revision
    this.set({ loading: true, imageError: null, image: null })
    try {
      const data = new Uint8Array(await file.arrayBuffer())
      if (revision !== this.revision) return
      const digest = files.length ? await sha256Hex(data) : null
      if (revision !== this.revision) return
      const known = files.find((f) => f.sha256 === digest)
      if (known && known.target !== TARGET_OF_ID[this.state.target]) {
        this.set({ imageError: 'role' })
        return
      }
      if (files.some((f) => f.name === file.name && f.sha256 !== digest)) {
        this.set({ imageError: 'download' })
        return
      }
      this.setImage({
        name: file.name,
        data,
        version: /-(v\d[^/]*?)\.uf2$/i.exec(known?.name ?? file.name)?.[1] ?? null,
        source: 'file',
      })
    } catch {
      if (revision === this.revision) this.set({ imageError: 'download' })
    } finally {
      if (revision === this.revision) this.set({ loading: false })
    }
  }

  setImage(img: Image) {
    const target = this.state.target
    const roles = img.name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((word) => TARGET_OF_ID.some((role) => word === role))
    if (
      (this.state.hw && this.state.hw !== [Hw.DONGLE, Hw.LEFT, Hw.RIGHT][target]) ||
      roles.some((role) => role !== TARGET_OF_ID[target])
    ) {
      this.set({ image: null, imageError: 'role' })
      return
    }
    const r = parseUf2(img.data, familyOfHw(target === Target.DONGLE ? Hw.DONGLE : Hw.LEFT))
    if (!r.ok) {
      this.set({ image: null, imageError: r.problem })
      return
    }
    this.set({ image: img, imageError: null })
  }

  next() {
    if (this.state.step === 'choose' && !this.state.loading && this.state.image)
      this.set({ step: 'bootloader', error: null })
  }

  back() {
    const order: Step[] = ['choose', 'bootloader', 'copy']
    const i = order.indexOf(this.state.step)
    if (i > 0) {
      this.revision++
      this.unwatch()
      this.set({ step: order[i - 1], error: null, loading: false })
    }
  }

  // ---- step 2: bootloader ------------------------------------------------------------

  /** USB reset can win the race with the reply, especially on the right BLE relay. */
  async enterBootloader() {
    if (this.state.step !== 'bootloader' || this.state.loading || !this.state.connected) return
    const revision = ++this.revision
    const { target } = this.state
    const client = this.session
    const state = this.store.getSnapshot()
    const direct = usbTarget(state)
    if (
      !client ||
      state.conn !== 'connected' ||
      this.store.device !== client ||
      (!state.demo && direct !== null && direct !== target)
    ) {
      this.set({ error: 'offline' })
      return
    }
    this.set({ loading: true, error: null })
    if (this.store.mock) this.store.mock.holdBootloader = target === Target.DONGLE
    const physical = !state.demo && direct === target
    let confirmed = true
    try {
      // Do not send a second reset if the first reply was lost.
      await client.request('BOOTLOADER', { target }, { retries: 0 })
    } catch (e) {
      if (revision !== this.revision) return
      if (e instanceof DeviceError && e.status !== 'TIMEOUT' && e.status !== 'CLOSED') {
        this.set({ loading: false, error: e.status === 'OFFLINE' ? 'offline' : 'bootloader' })
        return
      }
      confirmed = false
    }
    if (revision !== this.revision) return

    // A send error may precede the disconnect event. Only removal of the exact
    // USB session counts here, never a radio dropout, host switch or UI close.
    const gone = physical ? () => this.store.wasUnplugged(client) : () => !this.boardOnline()
    let left =
      (physical || confirmed) &&
      (await this.waitFor(gone, confirmed ? LEAVE_TIMEOUT_MS : DISCONNECT_GRACE_MS))
    if (revision !== this.revision) return
    if (physical && !left) left = await this.store.checkUsbRemoval(client)
    if (revision !== this.revision) return
    if (!confirmed && !left) {
      this.set({ loading: false, error: 'noAck' })
      return
    }
    // This only invites the user to pick the UF2 drive. Its ID is checked before writing.
    this.set({ loading: false, step: 'copy', error: left ? null : 'stillThere' })
  }

  /** The user restarted it by hand (ADJ key). */
  skipBootloader() {
    this.revision++
    this.unwatch()
    this.set({ step: 'copy', error: null, loading: false })
  }

  // ---- step 3: copy -------------------------------------------------------------------

  get canWriteDrive() {
    return this.picker() !== null
  }

  async copyToDrive() {
    const picker = this.picker()
    const img = this.state.image
    if (!picker || !img || this.state.step !== 'copy') return
    const revision = ++this.revision
    this.set({ error: null })
    let picked
    try {
      picked = await pickDrive(picker)
    } catch (e) {
      if (revision !== this.revision) return
      const p = e instanceof DriveError ? e.problem : 'other'
      if (p !== 'cancelled') this.set({ error: p === 'notUf2' ? 'notUf2' : 'pick' })
      return
    }
    if (revision !== this.revision || this.state.step !== 'copy') return
    const expected = this.state.target === Target.DONGLE ? 'nRF52833-axis57dongle-v1' : 'nRF52840-nicenano'
    const simulated = this.store.mock && picked.boardId === 'AXIS57-demo'
    if (!simulated && picked.boardId !== expected) {
      this.set({ error: 'wrongDrive', boardId: picked.boardId })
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
    const direct = usbTarget(s)
    if (!s.demo && direct !== null) return direct === this.state.target && this.store.device !== this.session
    if (this.state.target === Target.DONGLE) return true
    return s.status?.half[this.state.target - 1].link === Link.UP
  }

  private boardVersion(): string | null {
    const { local, info: boards } = this.store.getSnapshot()
    if (local?.target === this.state.target && local.version) return local.version
    const info = boards[this.state.target]
    return info?.present ? info.version : null
  }

  private async verify(written: 'ok' | 'unconfirmed') {
    if (!this.state.connected) {
      this.set({ step: 'done', result: written === 'ok' ? 'ok' : 'unconfirmed' })
      return
    }
    this.set({ step: 'verify' })
    const revision = this.revision
    const want = this.state.image?.version ?? null
    const back = await this.waitFor(() => {
      if (!this.boardOnline()) return false
      const v = this.boardVersion()
      return !want || (v !== null && compareVersions(v, want) === 0) || v === want
    }, VERIFY_TIMEOUT_MS)
    if (revision !== this.revision) return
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
