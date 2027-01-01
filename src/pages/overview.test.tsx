import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import { BATTERY_UNKNOWN, Channel, Link, MAC_UNKNOWN, SlotType, Target, Via } from '@/protocol/constants'

const CHROME =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36'
const env = { hasHid: true, secure: true, userAgent: CHROME }

async function connected(opts = {}) {
  await i18n.changeLanguage('en')
  const store = new DeviceStore(null)
  render(<App env={env} store={store} />)
  await store.connectDemo({ latency: 1, ...opts })
  await screen.findByTestId('overview')
  return store
}

describe('Overview', () => {
  it('shows batteries, links and versions from the dongle', async () => {
    await connected()
    const left = screen.getByTestId('half-0')
    expect(within(left).getByText('86')).toBeInTheDocument()
    expect(within(left).getByText('Connected')).toBeInTheDocument()
    expect(within(screen.getByTestId('half-1')).getByTestId('power-1')).toHaveTextContent('Charging')
    expect(await screen.findByTestId('dongle-version')).toHaveTextContent('v0.2.0')
    expect(screen.getByTestId('connection-pill')).toHaveTextContent('Demo')
  })

  it('shows an offline half and disables its actions', async () => {
    await connected({ rightOffline: true })
    const right = screen.getByTestId('half-1')
    expect(within(right).getByText('Not connected')).toBeInTheDocument()
    expect(within(right).getByTestId('identify-2')).toBeDisabled()
  })

  it('does not infer an upgrade from missing version information', async () => {
    await connected({ oldHalves: true })
    expect(within(screen.getByTestId('half-0')).getByText('not reported')).toBeInTheDocument()
  })

  it('does not mistake a right USB configuration link for an active typing host', async () => {
    const store = await connected({ via: Via.RIGHT, noSlots: true })
    const mock = store.mock!
    mock.mac = MAC_UNKNOWN
    mock.channel = Channel.UNKNOWN
    mock.setHalf(0, { link: Link.OFFLINE })
    mock.setHalf(1, { battery: BATTERY_UNKNOWN })
    await store.refreshStatus()
    await waitFor(() => expect(screen.getByTestId('mac-mode')).toHaveTextContent('Mac mode–'))
    expect(screen.getByTestId('channel-bar')).not.toHaveTextContent('Connected')
    expect(screen.getByTestId('power-1')).toHaveTextContent('Charging')
    expect(within(screen.getByTestId('half-1')).queryByText('255')).toBeNull()
  })

  it('keeps a USB receiver visible when the keyboard goes to sleep', async () => {
    const store = await connected()
    store.mock!.setHalf(0, { link: Link.OFFLINE })
    const card = await screen.findByTestId('dongle-card')
    expect(within(card).getByTestId('dongle-version')).toHaveTextContent('v0.2.0')
    expect(card).toHaveTextContent('Standby')
  })

  it('does not mark a dongle as active while typing over USB', async () => {
    const store = await connected({ via: Via.LEFT })
    await screen.findByTestId('dongle-current-3')
    store.mock!.channel = Channel.WIRED
    await store.refreshStatus()
    await waitFor(() => expect(screen.getByTestId('dongle-card-3')).toHaveTextContent('Standby'))
    expect(screen.queryByTestId('dongle-current-3')).toBeNull()
  })

  it('identify asks the dongle to flash that board', async () => {
    const store = await connected()
    const seen: number[] = []
    store.mock!.onIdentify = (t) => seen.push(t)
    await userEvent.click(screen.getByTestId('identify-1'))
    await waitFor(() => expect(seen).toEqual([Target.LEFT]))
  })

  it('follows status events', async () => {
    const store = await connected()
    store.mock!.setHalf(0, { link: Link.OFFLINE })
    await waitFor(() =>
      expect(within(screen.getByTestId('half-0')).getByText('Not connected')).toBeInTheDocument(),
    )
  })

  it('updates a half when it reports new firmware (EVT_INFO)', async () => {
    const store = await connected({ oldHalves: true })
    const info = {
      target: 2,
      present: 1,
      proto: 1,
      hw: 17,
      caps: 1,
      cfg_crc: 1,
      version: 'v0.3.0',
      device_id: '0000000000000000',
    }
    store.mock!.setHalf(1, { info })
    await waitFor(() => expect(within(screen.getByTestId('half-1')).getByText('v0.3.0')).toBeInTheDocument())
  })

  it('shows the sync of a changed configuration, also for an offline half', async () => {
    const store = await connected({ rightOffline: true })
    const m = store.mock!
    m.syncDelay = 50
    m.settings[7] = 10
    m.configChanged()
    await waitFor(() =>
      expect(within(screen.getByTestId('half-1')).getByText('Syncs when connected')).toBeInTheDocument(),
    )
    await waitFor(() => expect(within(screen.getByTestId('half-0')).getByText('In sync')).toBeInTheDocument())
    m.setHalf(1, { link: Link.UP })
    await waitFor(() => expect(within(screen.getByTestId('half-1')).getByText('In sync')).toBeInTheDocument())
  })

  it('puts the connected dongles right of the halves, in slot order', async () => {
    const store = await connected({ dongles: { 3: Link.UP, 5: Link.UP, 8: Link.UP, 6: Link.OFFLINE } })
    const col = await screen.findByTestId('dongles')
    await waitFor(() => expect(within(col).getAllByRole('heading')).toHaveLength(3))
    expect(
      within(col)
        .getAllByRole('heading')
        .map((h) => h.textContent),
    ).toEqual(['2.4G · Slot 4', '2.4G · Slot 6', '2.4G · Slot 9'])
    expect(screen.queryByTestId('dongle-card-6')).toBeNull() // offline: not shown
    // every card draws the dongle, online
    for (const slot of [3, 5, 8]) {
      const art = within(screen.getByTestId(`dongle-card-${slot}`)).getByTestId('dongle-art')
      expect(art).not.toHaveAttribute('data-inactive')
    }
    // after the halves in the grid
    const grid = col.parentElement!
    expect([...grid.children].map((c) => c.getAttribute('data-testid'))).toEqual([
      'half-0',
      'half-1',
      'dongles',
    ])
    // the selected slot is marked; only the dongle the page runs through has a version
    expect(within(screen.getByTestId('dongle-card-3')).getByTestId('dongle-current-3')).toBeInTheDocument()
    expect(within(screen.getByTestId('dongle-card-5')).queryByTestId('dongle-version')).toBeNull()
    store.mock!.selectSlot(5)
    expect(await screen.findByTestId('connect-page')).toHaveTextContent('Keyboard switched')
    expect(store.getSnapshot().conn).toBe('idle')
  })

  it('has no dongle column without a connected dongle', async () => {
    const store = await connected({ dongles: { 3: Link.OFFLINE } })
    store.mock!.via = Via.LEFT
    store.mock!.selectSlot(0)
    await store.refreshStatus()
    await waitFor(() => expect(screen.queryByTestId('dongle-card-3')).toBeNull())
    expect(screen.queryByTestId('dongles')).toBeNull()
    expect(store.mock!.slots[3].type).toBe(SlotType.DONGLE)
  })

  it('shows the one dongle of firmware without slots', async () => {
    await connected({ noSlots: true })
    expect(await screen.findByTestId('dongle-card')).toBeInTheDocument()
    expect(screen.getByTestId('dongle-version')).toHaveTextContent('v0.2.0')
  })

  it('shows the Mac mode of the current channel in the channel bar', async () => {
    await connected()
    expect(within(screen.getByTestId('channel-bar')).getByTestId('mac-mode')).toHaveTextContent('Mac mode')
  })

  it('disconnect returns to the connect page', async () => {
    await connected()
    await userEvent.click(screen.getByTestId('disconnect'))
    expect(await screen.findByTestId('connect-page')).toBeInTheDocument()
  })

  it('shows the channel and how the page is connected', async () => {
    const store = await connected()
    const bar = screen.getByTestId('channel-bar')
    expect(within(bar).getByTestId('channel')).toHaveTextContent('2.4G dongle')
    expect(within(bar).getByTestId('via')).toHaveTextContent('2.4G dongle')
    const mock = store.mock!
    mock.via = Via.RIGHT
    mock.selectSlot(1) // slot 2 = BT2
    await store.refreshStatus()
    await waitFor(() => expect(within(bar).getByTestId('channel')).toHaveTextContent('Bluetooth 2'))
    expect(within(bar).getByTestId('via')).toHaveTextContent('right half')
    mock.selectSlot(7) // slot 8: no channel value, the slot number
    await store.refreshStatus()
    await waitFor(() => expect(within(bar).getByTestId('channel')).toHaveTextContent('Bluetooth 8'))
    // dongles have no light: nothing to identify
    expect(screen.queryByTestId('identify-0')).toBeNull()
  })

  it('lights the keys held on the keyboard and stops key events when leaving', async () => {
    const store = await connected()
    const mock = store.mock!
    await waitFor(() => expect(mock.keyEvents).toBe(true))
    const key = () => screen.getByTestId('half-art-L').querySelector('[data-pos="12"]')!
    mock.pressKey(12, true)
    await waitFor(() => expect(key()).toHaveAttribute('data-down'))
    mock.pressKey(12, false)
    await waitFor(() => expect(key()).not.toHaveAttribute('data-down'))

    await userEvent.click(screen.getByTestId('nav-settings'))
    await waitFor(() => expect(mock.keyEvents).toBe(false))
  })
})
