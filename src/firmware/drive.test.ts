import { describe, expect, it } from 'vitest'
import { DriveError, memoryDrive, pickDrive, writeImage, type Drive } from './drive'
import { makeUf2 } from './uf2'

describe('UF2 drive', () => {
  it('picks a UF2 bootloader drive and reads its board id', async () => {
    const d = memoryDrive(() => {})
    const p = await pickDrive(async () => d)
    expect(p.boardId).toBe('nRF52840-axis57-demo')
  })
  it('refuses a folder that is not a UF2 drive, and reports a cancelled picker', async () => {
    const notUf2: Drive = {
      name: 'Documents',
      getFileHandle: async () => {
        throw new DOMException('', 'NotFoundError')
      },
    }
    await expect(pickDrive(async () => notUf2)).rejects.toMatchObject({ problem: 'notUf2' })
    await expect(
      pickDrive(async () => {
        throw new DOMException('', 'AbortError')
      }),
    ).rejects.toBeInstanceOf(DriveError)
  })
  it('writes the whole image with progress', async () => {
    let got: Uint8Array | null = null
    const img = makeUf2(200) // 100 KB: several chunks
    const steps: number[] = []
    expect(
      await writeImage(
        memoryDrive((d) => (got = d)),
        img,
        (f) => steps.push(f),
      ),
    ).toBe('ok')
    expect(got!.length).toBe(img.length)
    expect(Array.from(got!.subarray(0, 32))).toEqual(Array.from(img.subarray(0, 32)))
    expect(steps.at(-1)).toBe(1)
    expect(steps.length).toBeGreaterThan(2)
  })
  it('treats a failed close as unconfirmed (bootloader restarted)', async () => {
    const d: Drive = {
      name: 'X',
      getFileHandle: async () => ({
        getFile: async () => new Blob([]),
        createWritable: async () => ({
          write: async () => {},
          close: async () => {
            throw new DOMException('', 'NotFoundError')
          },
        }),
      }),
    }
    expect(await writeImage(d, makeUf2(1))).toBe('unconfirmed')
  })
  it('reports a read-only drive', async () => {
    const d: Drive = {
      name: 'X',
      getFileHandle: async () => {
        throw new DOMException('', 'NotAllowedError')
      },
    }
    await expect(writeImage(d, makeUf2(1))).rejects.toMatchObject({ problem: 'readOnly' })
  })
})
