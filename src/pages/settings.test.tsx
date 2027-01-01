import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import { Link, Setting, Via } from '@/protocol/constants'
import { DeviceStoreContext } from '@/device/context'
import { useSettings } from '@/device/use-settings'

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
    expect((await screen.findAllByText("Saving to the keyboard's flash failed.")).length).toBeGreaterThan(0)
    await waitFor(() => expect(screen.getByTestId('mic-tail-value')).toHaveTextContent('150 ms'))
    expect(mock.settings[Setting.MIC_TAIL_MS]).toBe(150)
  })

  it('rolls consecutive failed edits back to the last acknowledged value', async () => {
    const store = new DeviceStore(null)
    await store.connectDemo({ latency: 0 })
    const onError = vi.fn()
    const { result, unmount } = renderHook(() => useSettings(onError), {
      wrapper: ({ children }) => (
        <DeviceStoreContext.Provider value={store}>{children}</DeviceStoreContext.Provider>
      ),
    })
    const id = Setting.MIC_TAIL_MS
    await waitFor(() => expect(result.current.values?.[id]).toBe(150))
    await act(async () => {
      await Promise.all([
        result.current.set(id, 200),
        result.current.set(id, 3000),
        result.current.set(id, 4000),
      ])
    })
    expect(onError).toHaveBeenCalledTimes(2)
    expect(result.current.values?.[id]).toBe(200)
    expect(store.mock!.settings[id]).toBe(200)
    unmount()
    await store.disconnect()
  })

  it('reloads settings when the left controller comes back through USB', async () => {
    const { mock } = await open({ via: Via.RIGHT })
    mock.setHalf(0, { link: Link.OFFLINE })
    await screen.findByRole('alert')
    expect(screen.queryByTestId('hold-short')).toBeNull()
    mock.settings[Setting.HOLD_SHORT_MS] = 1400
    mock.setHalf(0, { link: Link.UP })
    expect(await screen.findByTestId('hold-short-value')).toHaveTextContent('1.4 s')
  })

  it('has no dongle Mac switch with the BLE topology (2.4G follows the profile)', async () => {
    await open()
    expect(screen.queryByTestId('mac-dongle')).toBeNull()
  })

  it('moves system selection out of settings and exposes radio policy', async () => {
    const { mock } = await open()
    expect(screen.queryByTestId('mac-ble-2')).toBeNull()
    const group = await screen.findByTestId('radio-policy')
    const buttons = within(group).getAllByRole('radio')
    expect(buttons.map((b) => b.textContent)).toEqual(['Performance', 'Balanced', 'Eco'])
    for (const [index, value] of [1, 0, 2].entries()) {
      await userEvent.click(buttons[index])
      await waitFor(() => expect(mock.radioPolicy).toBe(value))
    }
  })

  it('configures tap exit without swallowing the triggering key contract', async () => {
    const { mock } = await open()
    const group = screen.getByTestId('mic-exit')
    expect(within(group).getByRole('radio', { name: 'Mic key only' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(within(group).getByRole('radio', { name: 'Any other key' }))
    await waitFor(() => expect(mock.settings[Setting.MIC_CANCEL_ON_KEY]).toBe(1))
  })

  it('keeps legacy purple until explicitly normalized and leaves brightness alone', async () => {
    const { mock } = await open()
    const field = within(screen.getByTestId('mic-color-a'))
    expect(field.getByLabelText('First colour HEX')).toHaveValue('#B500FF')
    mock.settings[Setting.MIC_LED_COLOR_A] = 0x2807
    window.location.hash = '#/firmware'
    await screen.findByTestId('firmware-page')
    window.location.hash = '#/settings'
    await screen.findByDisplayValue('#290039')
    const legacyField = within(screen.getByTestId('mic-color-a'))
    const brightness = mock.settings[Setting.LED_MAX_PCT]
    expect(mock.settings[Setting.MIC_LED_COLOR_A]).toBe(0x2807)
    await userEvent.click(legacyField.getByRole('button', { name: 'Remove extra dimming' }))
    await waitFor(() => expect(legacyField.getByLabelText('First colour HEX')).toHaveValue('#B500FF'))
    expect(mock.settings[Setting.LED_MAX_PCT]).toBe(brightness)
    await userEvent.click(legacyField.getByRole('button', { name: /White/ }))
    await waitFor(() => expect(mock.settings[Setting.MIC_LED_COLOR_A]).toBe(0xffff))
    expect(mock.settings[Setting.LED_MAX_PCT]).toBe(brightness)
  })

  it('edits all three microphone light modes and RGB565 colours', async () => {
    const { mock } = await open()
    const preview = screen.getByTestId('mic-led-preview')
    expect(preview.querySelectorAll('[data-led]')).toHaveLength(2)
    expect(preview.querySelector('[data-led="L"]')).toBeInTheDocument()
    expect(preview.querySelector('[data-led="R"]')).toBeInTheDocument()
    expect(screen.getByTestId('mic-effect').querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(3)

    await userEvent.click(within(screen.getByTestId('mic-effect')).getByRole('radio', { name: 'Rainbow' }))
    expect(await screen.findByTestId('mic-rainbow')).toBeInTheDocument()
    expect(screen.queryByTestId('mic-color-a')).toBeNull()
    const rainbow = screen.getByTestId('mic-rainbow').querySelector('input[type=range]') as HTMLInputElement
    rainbow.focus()
    fireEvent.keyDown(rainbow, { key: 'ArrowRight' })
    await waitFor(() => expect(mock.settings[Setting.MIC_LED_RAINBOW_MS]).toBe(6500))

    await userEvent.click(
      within(screen.getByTestId('mic-effect')).getByRole('radio', { name: 'Two colours' }),
    )
    expect(await screen.findByTestId('mic-color-a')).toBeInTheDocument()
    expect(screen.getByTestId('mic-color-b')).toBeInTheDocument()
    const hex = within(screen.getByTestId('mic-color-a')).getByLabelText('First colour HEX')
    await userEvent.clear(hex)
    await userEvent.type(hex, '#FF0000')
    await waitFor(() => expect(mock.settings[Setting.MIC_LED_COLOR_A]).toBe(0xf800))
    expect(screen.getByTestId('mic-blink-value')).toHaveTextContent('500 ms')
  })

  it('rolls back a rejected microphone mode change', async () => {
    const { mock } = await open()
    mock.failNext = { cmd: 'SET_SETTING', status: 'STORAGE' }
    await userEvent.click(within(screen.getByTestId('mic-effect')).getByRole('radio', { name: 'Rainbow' }))
    expect((await screen.findAllByText("Saving to the keyboard's flash failed.")).length).toBeGreaterThan(0)
    await waitFor(() =>
      expect(within(screen.getByTestId('mic-effect')).getByRole('radio', { name: 'Solid' })).toHaveAttribute(
        'aria-checked',
        'true',
      ),
    )
  })

  it('keeps old settings usable and never sends unsupported microphone settings', async () => {
    const { mock } = await open({ oldSettings: true })
    expect(screen.getByTestId('mic-settings-upgrade')).toHaveTextContent('Update both keyboard halves')
    expect(screen.queryByTestId('mic-exit')).toBeNull()
    expect(screen.queryByTestId('mic-effect')).toBeNull()
    const tail = screen.getByTestId('mic-tail').querySelector('input[type=range]') as HTMLInputElement
    tail.focus()
    fireEvent.keyDown(tail, { key: 'ArrowRight' })
    await waitFor(() => expect(mock.settings[Setting.MIC_TAIL_MS]).toBe(160))
    expect(
      mock.log.some((entry) => entry.cmd === 'SET_SETTING' && Number(entry.args.id) > Setting.LED_MAX_PCT),
    ).toBe(false)
  })

  it('resets after confirmation', async () => {
    const { mock } = await open()
    mock.settings[Setting.SLEEP_MIN] = 5
    await userEvent.click(screen.getByRole('button', { name: /First colour · White/ }))
    await userEvent.click(screen.getByTestId('reset-settings'))
    await userEvent.click(screen.getByTestId('confirm-ok'))
    await waitFor(() => expect(mock.log.some((l) => l.cmd === 'RESET_SETTINGS')).toBe(true))
    await waitFor(() => expect(screen.getByTestId('sleep')).toHaveTextContent('30 minutes'))
    expect(screen.getByLabelText('First colour HEX')).toHaveValue('#B500FF')
  })
})
