import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import { Channel, Link, StatusFlag, Via } from '@/protocol/constants'

// a plain function, not vi.fn: a spy that rejects is reported as a failure
const open = vi.hoisted(() => ({ impl: (async () => undefined) as (demo: boolean) => Promise<unknown> }))
vi.mock('@/audio/backend', async (orig) => ({
  ...(await orig<typeof import('@/audio/backend')>()),
  openTestMic: (demo: boolean) => open.impl(demo),
}))
import { MicOpenError } from '@/audio/backend'

const env = {
  hasHid: true,
  secure: true,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36',
}

const fakeMic = () => ({
  label: 'axis57 Keyboard Analog Mono',
  source: { stream: { getAudioTracks: () => [] } as unknown as MediaStream, close: vi.fn() },
  meter: { level: () => -30, waveform: () => new Float32Array(8), disconnect: vi.fn() },
  close: vi.fn(),
})

async function openPage(opts = {}) {
  await i18n.changeLanguage('en')
  window.location.hash = '#/microphone'
  const store = new DeviceStore(null)
  render(<App env={env} store={store} />)
  await store.connectDemo({ latency: 0, ...opts })
  await screen.findByTestId('mic-page')
  return { store, mock: store.mock! }
}

const lastMicTest = (log: { cmd: string; args: Record<string, unknown> }[]) =>
  log.filter((l) => l.cmd === 'MIC_TEST').at(-1)?.args

describe('Microphone test', () => {
  it('turns the keyboard mic on, shows the device and stops', async () => {
    const m = fakeMic()
    open.impl = async () => m
    const { mock } = await openPage()
    await userEvent.click(screen.getByTestId('mic-start'))
    expect(await screen.findByTestId('mic-label')).toHaveTextContent('axis57 Keyboard Analog Mono')
    expect(lastMicTest(mock.log)).toEqual({ on: 1, seconds: 60 })
    expect(mock.flags & StatusFlag.MIC_TEST).toBeTruthy()
    expect(screen.getByTestId('mic-left')).toHaveTextContent('60 s left')
    await userEvent.click(screen.getByTestId('mic-stop'))
    await waitFor(() => expect(lastMicTest(mock.log)).toEqual({ on: 0, seconds: 0 }))
    expect(m.close).toHaveBeenCalled()
  })

  it('explains a denied permission without opening the keyboard mic', async () => {
    open.impl = async () => {
      throw new MicOpenError('denied')
    }
    const { mock } = await openPage()
    await userEvent.click(screen.getByTestId('mic-start'))
    expect(await screen.findByTestId('mic-error')).toHaveTextContent('not allowed to use the microphone')
    expect(lastMicTest(mock.log)).toBeUndefined()
  })

  it('names the missing active microphone and never starts another channel', async () => {
    open.impl = async () => {
      throw new MicOpenError('notFound')
    }
    const { mock } = await openPage({ via: Via.RIGHT })
    expect(screen.getByTestId('mic-target')).toHaveTextContent('axis57 2.4G')
    await userEvent.click(screen.getByTestId('mic-start'))
    expect(await screen.findByTestId('mic-error')).toHaveTextContent('axis57 2.4G')
    expect(lastMicTest(mock.log)).toBeUndefined()
  })

  it('cancels a pending permission request when the output changes', async () => {
    const m = fakeMic()
    let resolve!: (m: unknown) => void
    open.impl = () =>
      new Promise((r) => {
        resolve = r
      })
    const { mock } = await openPage({ via: Via.LEFT })
    await userEvent.click(screen.getByTestId('mic-start'))
    mock.selectSlot(1)
    await waitFor(() => expect(screen.getByTestId('mic-target')).toHaveTextContent('axis57 Bluetooth'))
    resolve(m)
    await waitFor(() => expect(m.close).toHaveBeenCalledOnce())
    expect(lastMicTest(mock.log)).toBeUndefined()
  })

  it('rechecks the keyboard even if a channel change event was missed', async () => {
    const m = fakeMic()
    const { mock } = await openPage({ via: Via.LEFT })
    open.impl = async () => {
      mock.channel = Channel.WIRED
      return m
    }
    await userEvent.click(screen.getByTestId('mic-start'))
    await waitFor(() => expect(screen.getByTestId('mic-target')).toHaveTextContent('axis57 Wired'))
    expect(m.close).toHaveBeenCalledOnce()
    expect(lastMicTest(mock.log)).toBeUndefined()
  })

  it('stops a live test on a slot change even when the device name is unchanged', async () => {
    const m = fakeMic()
    open.impl = async () => m
    const { mock } = await openPage({ via: Via.LEFT })
    mock.selectSlot(0)
    await waitFor(() => expect(screen.getByTestId('mic-target')).toHaveTextContent('axis57 Bluetooth'))
    await userEvent.click(screen.getByTestId('mic-start'))
    await screen.findByTestId('mic-label')
    mock.selectSlot(2)
    await waitFor(() => expect(lastMicTest(mock.log)).toEqual({ on: 0, seconds: 0 }))
    expect(m.close).toHaveBeenCalledOnce()
  })

  it('stops the test on the dongle when leaving the page', async () => {
    open.impl = async () => fakeMic()
    const { mock } = await openPage()
    await userEvent.click(screen.getByTestId('mic-start'))
    await screen.findByTestId('mic-stop')
    await userEvent.click(screen.getByTestId('nav-overview'))
    await waitFor(() => expect(lastMicTest(mock.log)).toEqual({ on: 0, seconds: 0 }))
  })
})

describe('Microphone test without the left half', () => {
  it('disables the test and says why', async () => {
    const { mock } = await openPage()
    mock.setHalf(0, { link: Link.OFFLINE })
    expect(await screen.findByTestId('mic-offline')).toBeInTheDocument()
    expect(screen.getByTestId('mic-start')).toBeDisabled()
  })
})
