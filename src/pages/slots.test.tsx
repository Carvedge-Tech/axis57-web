import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import type { MockOptions } from '@/device/mock'
import { Channel, Link, MacState, SlotFlag, SlotType, Via } from '@/protocol/constants'

const env = {
  hasHid: true,
  secure: true,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36',
}

async function open(opts: MockOptions = {}) {
  await i18n.changeLanguage('en')
  window.location.hash = '#/slots'
  const store = new DeviceStore(null)
  render(<App env={env} store={store} />)
  await store.connectDemo({ latency: 1, ...opts })
  await screen.findByTestId('slots-page')
  return { store, mock: store.mock! }
}

async function pick(slot: number, label: string) {
  await userEvent.click(
    within(screen.getByTestId('slot-' + slot + '-type')).getByRole('radio', { name: label }),
  )
}

describe('Wireless slots', () => {
  it('lists the ten slots with their type, link and the selected one', async () => {
    await open()
    await screen.findByTestId('slot-10')
    expect(screen.getByTestId('slot-1-type')).toHaveTextContent('Bluetooth')
    expect(screen.getByTestId('slot-4-type')).toHaveTextContent('2.4G dongle')
    expect(screen.getByTestId('slot-1-link')).toHaveTextContent('Connected')
    expect(screen.getByTestId('slot-2-link')).toHaveTextContent('Not connected')
    expect(screen.getByTestId('slot-4')).toHaveAttribute('data-active')
    expect(screen.getByTestId('slot-4')).toHaveTextContent('Dongle of this set')
    expect(screen.getByTestId('slot-7')).toHaveTextContent('#2 + 8')
  })

  it('distinguishes the selected wireless slot from wired input', async () => {
    const { store, mock } = await open({ via: Via.LEFT })
    const slot = await screen.findByTestId('slot-4')
    mock.channel = Channel.WIRED
    await store.refreshStatus()
    await screen.findByTestId('slots-wired')
    expect(slot).not.toHaveAttribute('data-active')
    expect(slot).toHaveTextContent('Standby')
    mock.selectSlot(3)
    await waitFor(() => expect(slot).toHaveAttribute('data-active'))
  })

  it('empties a slot after asking (its bond goes)', async () => {
    const { mock } = await open()
    await screen.findByTestId('slot-9')
    await pick(9, 'Empty')
    const dlg = await screen.findByTestId('confirm-dialog')
    expect(dlg).toHaveTextContent('forgotten')
    await userEvent.click(within(dlg).getByRole('button', { name: 'Change' }))
    await waitFor(() => expect(mock.slots[8].type).toBe(SlotType.EMPTY))
    await waitFor(() => expect(screen.getByTestId('slot-9-type')).toHaveTextContent('Empty'))
  })

  it('an empty slot changes without asking; a second dongle is not offered', async () => {
    const { mock } = await open({ maxDongles: 1 })
    await screen.findByTestId('slot-6')
    await pick(6, 'Empty')
    await userEvent.click(
      within(await screen.findByTestId('confirm-dialog')).getByRole('button', { name: 'Change' }),
    )
    await waitFor(() => expect(screen.getByTestId('slot-6-type')).toHaveTextContent('Empty'))
    expect(mock.slots[5].link).toBe(Link.UNPAIRED)
    const group = within(screen.getByTestId('slot-6-type'))
    expect(group.getByRole('radio', { name: '2.4G dongle' })).toBeDisabled()
    await pick(6, 'Bluetooth')
    expect(screen.queryByTestId('confirm-dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(mock.slots[5].type).toBe(SlotType.BT))
  })

  it('sets the Mac mode of a Bluetooth slot', async () => {
    const { mock } = await open()
    const row = await screen.findByTestId('slot-7')
    await userEvent.click(within(row).getByRole('radio', { name: 'Mac' }))
    await waitFor(() => expect(mock.slots[6].mac).toBe(MacState.MAC))
    await userEvent.click(within(screen.getByTestId('slot-4')).getByRole('radio', { name: 'Mac' }))
    await waitFor(() => expect(mock.slots[3].mac).toBe(MacState.MAC))
  })

  it('pairs a new dongle with slot 4', async () => {
    const { mock, store } = await open()
    mock.bindStepMs = 20
    const row = await screen.findByTestId('slot-4')
    await userEvent.click(within(row).getByTestId('slot-4-pair'))
    const dlg = await screen.findByTestId('pair-dialog')
    await userEvent.click(within(dlg).getByTestId('pair-start'))
    await waitFor(
      () => expect(within(dlg).getByTestId('pair-result')).toHaveTextContent('Slot 4 now uses this dongle'),
      {
        timeout: 4000,
      },
    )
    expect(mock.slots[3].flags & SlotFlag.BOUND).toBe(SlotFlag.BOUND)
    expect(store.demoNewDongle?.boundTo).not.toBeNull()
    await userEvent.click(within(dlg).getByTestId('pair-close'))
    await waitFor(() => expect(screen.getByTestId('slot-4')).toHaveTextContent('Paired dongle'))
    expect(within(screen.getByTestId('slot-4')).getByTestId('slot-4-pair')).toHaveTextContent('Pair again')
  })

  it('reports a dongle the keyboard cannot find', async () => {
    const { mock, store } = await open()
    mock.bindStepMs = 20
    await screen.findByTestId('slot-4')
    await userEvent.click(screen.getByTestId('slot-4-pair'))
    const dlg = await screen.findByTestId('pair-dialog')
    // the dongle is opened (created on first use), then carried away
    const orig = store.openPairDongle.bind(store)
    store.openPairDongle = async () => {
      const d = await orig()
      mock.nearby = []
      return d
    }
    await userEvent.click(within(dlg).getByTestId('pair-start'))
    await waitFor(() => expect(within(dlg).getByTestId('pair-result')).toHaveTextContent('did not find'), {
      timeout: 4000,
    })
    expect(within(dlg).getByTestId('pair-start')).toHaveTextContent('Try again')
  })

  it('explains older firmware', async () => {
    await open({ noSlots: true })
    expect(await screen.findByTestId('slots-message')).toHaveTextContent('no wireless slots yet')
  })
})
