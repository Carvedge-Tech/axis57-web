import { afterEach, expect, it, vi } from 'vitest'
import { openTestMic } from './backend'

function devices() {
  const stop = vi.fn()
  const close = vi.fn(async () => {})
  const stream = { getTracks: () => [{ stop }] }
  const getUserMedia = vi.fn(async () => stream)
  const enumerateDevices = vi.fn(async () => [
    { kind: 'audioinput', deviceId: 'other', label: 'axis57 Bluetooth' },
    { kind: 'audioinput', deviceId: 'wanted', label: 'Microphone (axis57 2.4G)' },
  ])
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia, enumerateDevices } })
  vi.stubGlobal(
    'AudioContext',
    class {
      close = close
      async resume() {}
      createAnalyser() {
        return {}
      }
      createMediaStreamSource() {
        return { connect() {}, disconnect() {} }
      }
    },
  )
  return { stop, close, getUserMedia, enumerateDevices }
}

afterEach(() => vi.unstubAllGlobals())

it('opens only the exact device and avoids a default mic probe when labels are visible', async () => {
  const { getUserMedia, stop, close } = devices()
  const mic = await openTestMic(false, 'axis57 2.4G', new AbortController().signal)
  expect(getUserMedia).toHaveBeenCalledExactlyOnceWith({
    audio: expect.objectContaining({ deviceId: { exact: 'wanted' } }),
  })
  mic.close()
  expect(stop).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
})

it('does not open a different device when the target is missing', async () => {
  const { getUserMedia, close } = devices()
  await expect(openTestMic(false, 'axis57 Wired', new AbortController().signal)).rejects.toMatchObject({
    kind: 'notFound',
  })
  expect(getUserMedia).not.toHaveBeenCalled()
  expect(close).toHaveBeenCalledOnce()
})

it('releases the permission probe when enumeration fails', async () => {
  const { enumerateDevices, stop, close } = devices()
  enumerateDevices.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('enumeration failed'))
  await expect(openTestMic(false, 'axis57 Wired', new AbortController().signal)).rejects.toMatchObject({
    kind: 'other',
  })
  expect(stop).toHaveBeenCalledOnce()
  expect(close).toHaveBeenCalledOnce()
})

it('does not reopen an input after permission arrives for a cancelled test', async () => {
  const { enumerateDevices, getUserMedia, stop } = devices()
  const abort = new AbortController()
  enumerateDevices.mockResolvedValueOnce([])
  getUserMedia.mockImplementationOnce(async () => {
    abort.abort()
    return { getTracks: () => [{ stop }] }
  })
  await expect(openTestMic(false, 'axis57 2.4G', abort.signal)).rejects.toThrow()
  expect(getUserMedia).toHaveBeenCalledOnce()
  expect(stop).toHaveBeenCalledOnce()
})
