import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import { Link, MacState, Setting } from '@/protocol/constants'

const env = {
  hasHid: true,
  secure: true,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36',
}

async function open(opts = {}) {
  await i18n.changeLanguage('en')
  window.location.hash = '#/settings'
  const store = new DeviceStore(null)
  render(<App env={env} store={store} />)
  await store.connectDemo({ latency: 1, ...opts })
  await screen.findByTestId('hold-short')
  return { store, mock: store.mock! }
}

// jsdom has no layout: Base UI keeps the thumb hidden, so query its range input
describe('Settings', () => {
  it('shows the values from the dongle', async () => {
    await open()
    expect(screen.getByTestId('hold-short-value')).toHaveTextContent('1.0 s')
    expect(screen.getByTestId('hold-long-value')).toHaveTextContent('2.0 s')
    expect(screen.getByTestId('mic-tail-value')).toHaveTextContent('150 ms')
    expect(screen.getByTestId('hotkey-base-value')).toHaveTextContent('CtrlAltF16')
    expect(screen.getByTestId('sleep')).toHaveTextContent('30 minutes')
  })

  it('sends a slider change on release', async () => {
    const { mock } = await open()
    const thumb = screen.getByTestId('hold-short').querySelector('input[type=range]') as HTMLInputElement
    thumb.focus()
    fireEvent.keyDown(thumb, { key: 'ArrowLeft' })
    await waitFor(() => expect(mock.settings[Setting.HOLD_SHORT_MS]).toBe(900))
    expect(screen.getByTestId('hold-short-value')).toHaveTextContent('0.9 s')
  })

  it('records a hotkey from the keyboard', async () => {
    const { mock } = await open()
    await userEvent.click(screen.getByTestId('hotkey-fn-record'))
    expect(screen.getByText('Press the keys…')).toBeInTheDocument()
    fireEvent.keyDown(window, { code: 'ControlLeft', key: 'Control' })
    fireEvent.keyDown(window, { code: 'ShiftLeft', key: 'Shift' })
    fireEvent.keyDown(window, { code: 'KeyD', key: 'D' })
    await waitFor(() => expect(mock.settings[Setting.MIC_HOTKEY_FN]).toBe(0x0307))
    expect(screen.getByTestId('hotkey-fn-value')).toHaveTextContent('CtrlShiftD')
  })

  it('rolls back a change the dongle refuses', async () => {
    const { mock } = await open()
    mock.failNext = { cmd: 'SET_SETTING', status: 'STORAGE' }
    const thumb = screen.getByTestId('mic-tail').querySelector('input[type=range]') as HTMLInputElement
    thumb.focus()
    fireEvent.keyDown(thumb, { key: 'ArrowRight' })
    expect(await screen.findByText("Saving to the keyboard's flash failed.")).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('mic-tail-value')).toHaveTextContent('150 ms'))
    expect(mock.settings[Setting.MIC_TAIL_MS]).toBe(150)
  })

  it('switches the dongle Mac mode', async () => {
    const { mock } = await open()
    await userEvent.click(screen.getByTestId('mac-dongle'))
    await waitFor(() => expect(mock.mac).toBe(MacState.MAC))
  })

  it('sets a BLE profile Mac mode, disabled while the left half is offline', async () => {
    const { mock } = await open()
    const row = screen.getByTestId('mac-ble-2')
    await userEvent.click(within(row).getByRole('radio', { name: 'PC' }))
    await waitFor(() => expect(mock.bleMac[1]).toBe(MacState.PC))
    mock.setHalf(0, { link: Link.OFFLINE })
    await waitFor(() =>
      expect(within(screen.getByTestId('mac-ble-1')).getByRole('radiogroup')).toHaveAttribute(
        'aria-disabled',
        'true',
      ),
    )
  })

  it('resets after confirmation', async () => {
    const { mock } = await open()
    mock.settings[Setting.SLEEP_MIN] = 5
    await userEvent.click(screen.getByTestId('reset-settings'))
    await userEvent.click(screen.getByTestId('confirm-ok'))
    await waitFor(() => expect(mock.log.some((l) => l.cmd === 'RESET_SETTINGS')).toBe(true))
    await waitFor(() => expect(screen.getByTestId('sleep')).toHaveTextContent('30 minutes'))
  })
})
