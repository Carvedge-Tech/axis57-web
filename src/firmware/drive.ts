/**
 * Writing a UF2 image to the bootloader's USB drive with the File System
 * Access API (Chromium): the user picks the drive once, the page writes
 * firmware.uf2 onto it. Everything here goes through small interfaces so
 * the demo and tests can use an in-memory drive.
 */

export interface DriveFile {
  getFile(): Promise<Blob>
  createWritable(): Promise<DriveWritable>
}

export interface DriveWritable {
  write(data: BufferSource | Blob): Promise<void>
  close(): Promise<void>
  abort?(): Promise<void>
}

export interface Drive {
  name: string
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<DriveFile>
}

export type DirectoryPicker = (opts: { mode: 'readwrite'; id?: string }) => Promise<Drive>

export function systemPicker(): DirectoryPicker | null {
  const w = window as unknown as { showDirectoryPicker?: DirectoryPicker }
  return typeof w.showDirectoryPicker === 'function' ? w.showDirectoryPicker.bind(window) : null
}

export type DriveProblem = 'cancelled' | 'notUf2' | 'readOnly' | 'other'

export class DriveError extends Error {
  readonly problem: DriveProblem
  constructor(problem: DriveProblem, cause?: unknown) {
    super(problem, { cause })
    this.problem = problem
  }
}

export interface PickedDrive {
  drive: Drive
  /** INFO_UF2.TXT, e.g. "UF2 Bootloader 0.11.0 ... Board-ID: nRF52840-nicenano" */
  info: string
  boardId: string | null
}

/** Ask for the drive and check it is a UF2 bootloader (INFO_UF2.TXT). */
export async function pickDrive(picker: DirectoryPicker): Promise<PickedDrive> {
  let drive: Drive
  try {
    // id: Chrome remembers the last place, so the next update starts there
    drive = await picker({ mode: 'readwrite', id: 'axis57-uf2' })
  } catch (e) {
    // AbortError also when Chrome refused a protected folder (it says why itself)
    throw new DriveError((e as DOMException)?.name === 'AbortError' ? 'cancelled' : 'other', e)
  }
  let info: string
  try {
    info = await (await (await drive.getFileHandle('INFO_UF2.TXT')).getFile()).text()
  } catch (e) {
    throw new DriveError('notUf2', e)
  }
  const m = /Board-ID:\s*(\S+)/i.exec(info)
  return { drive, info, boardId: m ? m[1] : null }
}

const CHUNK = 32 * 1024

/**
 * Write @p data as firmware.uf2. 'unconfirmed': everything was written but
 * closing failed, which is normal when the bootloader restarts as soon as
 * the last block arrives (the drive is gone before the browser finishes).
 */
export async function writeImage(
  d: Drive,
  data: Uint8Array,
  onProgress?: (fraction: number) => void,
): Promise<'ok' | 'unconfirmed'> {
  let w: DriveWritable
  try {
    w = await (await d.getFileHandle('firmware.uf2', { create: true })).createWritable()
  } catch (e) {
    const name = (e as DOMException)?.name
    throw new DriveError(
      name === 'NotAllowedError' || name === 'NoModificationAllowedError' ? 'readOnly' : 'other',
      e,
    )
  }
  try {
    for (let o = 0; o < data.length; o += CHUNK) {
      await w.write(data.subarray(o, Math.min(data.length, o + CHUNK)) as Uint8Array<ArrayBuffer>)
      onProgress?.(Math.min(1, (o + CHUNK) / data.length))
    }
  } catch (e) {
    await w.abort?.().catch(() => {})
    throw new DriveError('other', e)
  }
  try {
    await w.close()
    return 'ok'
  } catch {
    return 'unconfirmed'
  }
}

/** In-memory UF2 drive (demo mode, tests). @p onWrite gets the written file. */
export function memoryDrive(
  onWrite: (data: Uint8Array) => void,
  info = 'UF2 Bootloader 0.11.0\nModel: axis57 (demo)\nBoard-ID: nRF52840-axis57-demo\n',
): Drive {
  return {
    name: 'NICENANO',
    async getFileHandle(name, opts) {
      if (name === 'INFO_UF2.TXT')
        return {
          getFile: async () => new Blob([info]),
          createWritable: async () => {
            throw new DOMException('', 'NotAllowedError')
          },
        }
      if (!opts?.create) throw new DOMException('', 'NotFoundError')
      return {
        getFile: async () => new Blob([]),
        createWritable: async () => {
          const parts: Uint8Array[] = []
          return {
            write: async (d) =>
              void parts.push(
                new Uint8Array(d instanceof Blob ? await d.arrayBuffer() : (d as Uint8Array).slice()),
              ),
            close: async () => {
              const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
              let o = 0
              for (const p of parts) {
                out.set(p, o)
                o += p.length
              }
              onWrite(out)
            },
          }
        },
      }
    },
  }
}
