import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import { readBackup } from '@/keys/backup'
import { DEFAULT_KEYMAP } from '@/keys/default-keymap'
import { exportKeymap, setBinding } from '@/keys/keymap-model'
import { BindingType as T } from '@/protocol/constants'

const env = {
  hasHid: true,
  secure: true,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36',
}

async function open() {
  await i18n.changeLanguage('en')
  window.location.hash = '#/keymap'
  const store = new DeviceStore(null)
  render(<App env={env} store={store} />)
  await store.connectDemo({ latency: 0 })
  await screen.findByTestId('key-12')
  return { store, mock: store.mock! }
}

describe('Keymap editor', () => {
  it('changes Caps Lock to Ctrl and saves', async () => {
    const { mock } = await open()
    await userEvent.click(screen.getByTestId('key-12'))
    expect(screen.getByTestId('picker-current')).toHaveTextContent('Caps Lock')
    await userEvent.click(screen.getByTestId('tab-modifiers'))
    await userEvent.click(screen.getByTestId('opt-k224'))
    expect(screen.getByTestId('changed-12')).toBeInTheDocument()
    expect(screen.getByTestId('unsaved-bar')).toHaveTextContent('1 unsaved change')
    await userEvent.click(screen.getByTestId('save'))
    await waitFor(() => expect(mock.keymap[0][12]).toEqual({ type: T.KEY, p1: 0, p2: 0xe0 }))
    await waitFor(() => expect(screen.queryByTestId('unsaved-bar')).not.toBeInTheDocument())
  })

  it('shows only the new layer after a layer change', async () => {
    await open()
    // left row 1 col 1 (position 7): Q on the base layer, F2 on FN
    const cap = () => screen.getByTestId('key-7')
    expect(cap()).toHaveTextContent('Q')
    await userEvent.click(screen.getByTestId('layer-fn'))
    await waitFor(() => expect(cap()).toHaveTextContent('F2'))
    expect(cap()).not.toHaveTextContent('Q')
    expect(within(cap()).getAllByTestId('legend-7')).toHaveLength(1)
    await userEvent.click(screen.getByTestId('layer-base'))
    await waitFor(() => expect(cap()).toHaveTextContent('Q'))
    expect(within(cap()).getAllByTestId('legend-7')).toHaveLength(1)
  })

  it('adds modifiers to a key and searches', async () => {
    const { mock } = await open()
    await userEvent.click(screen.getByTestId('layer-fn'))
    await userEvent.click(screen.getByTestId('key-30'))
    await userEvent.type(screen.getByTestId('picker-search'), 'home')
    await userEvent.click(screen.getByTestId('opt-k74'))
    await userEvent.click(screen.getByTestId('mod-Shift'))
    await userEvent.click(screen.getByTestId('save'))
    await waitFor(() => expect(mock.keymap[1][30]).toEqual({ type: T.KEY, p1: 0x02, p2: 0x4a }))
  })

  it('explains fixed keys instead of offering a picker', async () => {
    await open()
    await userEvent.click(screen.getByTestId('key-26'))
    expect(screen.getByTestId('picker-locked')).toHaveTextContent('Layer keys stay where they are')
    await userEvent.click(screen.getByTestId('layer-adj'))
    await userEvent.click(screen.getByTestId('key-12'))
    expect(screen.getByTestId('picker-locked')).toHaveTextContent('bootloader')
  })

  it('offers Transparent only above the base layer', async () => {
    await open()
    await userEvent.click(screen.getByTestId('key-12'))
    await userEvent.click(screen.getByTestId('tab-special'))
    expect(screen.getByTestId('special-trans')).toBeDisabled()
    await userEvent.click(screen.getByTestId('layer-sys'))
    await userEvent.click(screen.getByTestId('tab-special'))
    expect(screen.getByTestId('special-trans')).toBeEnabled()
  })

  it('puts a wireless slot key on FN', async () => {
    const { mock } = await open()
    await userEvent.click(screen.getByTestId('layer-fn'))
    await userEvent.click(screen.getByTestId('key-12'))
    await userEvent.click(screen.getByTestId('tab-special'))
    await userEvent.click(screen.getByTestId('special-slot-6'))
    expect(screen.getByTestId('special-slot-6')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByTestId('save'))
    await waitFor(() => expect(mock.keymap[1][12]).toEqual({ type: T.HOLD_ACT, p1: 10, p2: 5 }))
  })

  it('undo and discard', async () => {
    await open()
    await userEvent.click(screen.getByTestId('key-12'))
    await userEvent.click(screen.getByTestId('tab-modifiers'))
    await userEvent.click(screen.getByTestId('opt-k224'))
    await userEvent.click(screen.getByTestId('undo'))
    await waitFor(() => expect(screen.queryByTestId('unsaved-bar')).not.toBeInTheDocument())
    await userEvent.click(screen.getByTestId('opt-k225'))
    await userEvent.click(screen.getByTestId('discard'))
    await waitFor(() => expect(screen.queryByTestId('unsaved-bar')).not.toBeInTheDocument())
    expect(screen.getByTestId('picker-current')).toHaveTextContent('Caps Lock')
  })

  it('imports a keymap file into the draft', async () => {
    const { mock } = await open()
    const map = setBinding(DEFAULT_KEYMAP, 0, 12, { type: T.KEY, p1: 0, p2: 0x29 })
    const file = new File([exportKeymap(map)], 'k.json', { type: 'application/json' })
    fireEvent.change(screen.getByTestId('import-file'), { target: { files: [file] } })
    expect(await screen.findByText('1 key imported. Save to use it.')).toBeInTheDocument()
    expect(mock.keymap[0][12]).toEqual(DEFAULT_KEYMAP[0][12]) // not yet
    await userEvent.click(screen.getByTestId('save'))
    await waitFor(() => expect(mock.keymap[0][12].p2).toBe(0x29))
  })

  // Each confirmation rereads both keymaps via asynchronous mock HID reports.
  // Allow the four 3s waits to complete even when native builds share the CPU.
  it(
    'offers a confirmed rollback after an interrupted restore without changing the draft',
    { timeout: 15000 },
    async () => {
      const { store, mock } = await open()
      const original = await readBackup(store)
      const target = JSON.parse(original.text)
      target.pc.layers[0][12] = [2, 0, 4]
      target.settings[8] = 43
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      vi.stubGlobal(
        'URL',
        Object.assign(class extends URL {}, {
          createObjectURL: () => 'blob:test',
          revokeObjectURL: () => {},
        }),
      )
      try {
        const file = new File([JSON.stringify(target)], 'backup.json')
        fireEvent.change(screen.getByTestId('restore-file'), { target: { files: [file] } })
        await screen.findByTestId('confirm-ok', {}, { timeout: 3000 })
        mock.failNext = { cmd: 'SET_SETTING', status: 'BAD_ARG' }
        await userEvent.click(screen.getByTestId('confirm-ok'))
        await screen.findByTestId('recovery', {}, { timeout: 3000 })
        expect(mock.keymap[0][12].p2).toBe(4)
        expect(screen.queryByTestId('unsaved-bar')).not.toBeInTheDocument()
        await userEvent.click(screen.getByTestId('recover-original'))
        await screen.findByTestId('confirm-ok', {}, { timeout: 3000 })
        expect(mock.keymap[0][12].p2).toBe(4)
        await userEvent.click(screen.getByTestId('confirm-ok'))
        await screen.findByText('Configuration restored and verified.', {}, { timeout: 3000 })
        expect(screen.queryByTestId('recovery')).not.toBeInTheDocument()
        expect(mock.keymap[0][12]).toEqual(DEFAULT_KEYMAP[0][12])
        expect(click).toHaveBeenCalledTimes(2)
      } finally {
        click.mockRestore()
        vi.unstubAllGlobals()
        await store.disconnect()
      }
    },
  )

  it('keeps the draft when leaving the page', async () => {
    await open()
    await userEvent.click(screen.getByTestId('key-12'))
    await userEvent.click(screen.getByTestId('tab-modifiers'))
    await userEvent.click(screen.getByTestId('opt-k224'))
    await userEvent.click(screen.getByTestId('nav-settings'))
    await screen.findByTestId('settings-page')
    await userEvent.click(screen.getByTestId('nav-keymap'))
    expect(await screen.findByTestId('unsaved-bar')).toBeInTheDocument()
    expect(within(screen.getByTestId('key-12')).getByText('Ctrl')).toBeInTheDocument()
  })

  it('tracks the real layer in the tester without editing or saving the draft', async () => {
    const { mock } = await open()
    await userEvent.click(screen.getByTestId('key-12'))
    await userEvent.click(screen.getByTestId('tab-modifiers'))
    await userEvent.click(screen.getByTestId('opt-k224'))
    await userEvent.click(screen.getByTestId('layer-sys'))
    await userEvent.click(screen.getByTestId('key-tester'))
    await screen.findByTestId('tester-bar')
    expect(screen.getByTestId('layer-base')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('key-12')).toBeDisabled()
    expect(screen.queryByTestId('picker-current')).toBeNull()
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'z', ctrlKey: true })
    await userEvent.click(screen.getByTestId('key-tester'))
    expect(screen.getByTestId('layer-sys')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('unsaved-bar')).toHaveTextContent('1 unsaved change')
    expect(mock.log.some((r) => r.cmd === 'KEYMAP_WRITE')).toBe(false)
  })

  it('key tester: lights pressed keys, follows the layer, counts tested keys, stops on the dongle', async () => {
    const { mock } = await open()
    await userEvent.click(screen.getByTestId('key-tester'))
    await waitFor(() => expect(mock.keyEvents).toBe(true))
    expect(screen.getByTestId('tester-count')).toHaveTextContent('0 of 57')

    mock.pressKey(12, true)
    await waitFor(() => expect(screen.getByTestId('key-12')).toHaveAttribute('data-down'))
    mock.pressKey(12, false)
    await waitFor(() => expect(screen.getByTestId('key-12')).not.toHaveAttribute('data-down'))
    expect(screen.getByTestId('tested-12')).toBeInTheDocument()

    // holding #1 shows layer FN, #1 + #2 the hidden layer
    mock.pressKey(56, true)
    await waitFor(() => expect(screen.getByTestId('layer-fn')).toHaveAttribute('aria-selected', 'true'))
    mock.pressKey(26, true)
    await waitFor(() => expect(screen.getByTestId('layer-adj')).toHaveAttribute('aria-selected', 'true'))
    mock.pressKey(26, false)
    mock.pressKey(56, false)
    await waitFor(() => expect(screen.getByTestId('layer-base')).toHaveAttribute('aria-selected', 'true'))
    expect(screen.getByTestId('tester-count')).toHaveTextContent('3 of 57')

    await userEvent.click(screen.getByTestId('key-tester'))
    await waitFor(() => expect(mock.keyEvents).toBe(false))
    expect(screen.queryByTestId('tester-bar')).not.toBeInTheDocument()
  })

  it('key tester is switched off on the dongle when leaving the page', async () => {
    const { mock } = await open()
    await userEvent.click(screen.getByTestId('key-tester'))
    await waitFor(() => expect(mock.keyEvents).toBe(true))
    // not the overview: it keeps key events on for its live keys
    await userEvent.click(screen.getByTestId('nav-settings'))
    await waitFor(() => expect(mock.keyEvents).toBe(false))
  })
})
