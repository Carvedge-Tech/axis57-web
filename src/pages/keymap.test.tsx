import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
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
})
