import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import { Link, Target, Via } from '@/protocol/constants'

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
    expect(screen.getByTestId('dongle-version')).toHaveTextContent('v0.2.0')
    expect(screen.getByTestId('connection-pill')).toHaveTextContent('Demo')
  })

  it('shows an offline half and disables its actions', async () => {
    await connected({ rightOffline: true })
    const right = screen.getByTestId('half-1')
    expect(within(right).getByText('Not connected')).toBeInTheDocument()
    expect(within(right).getByTestId('identify-2')).toBeDisabled()
  })

  it('flags halves without info support as needing an update', async () => {
    await connected({ oldHalves: true })
    expect(within(screen.getByTestId('half-0')).getByText('Update needed')).toBeInTheDocument()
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
    mock.selectSlot(1) // slot 2 = BT2
    mock.via = Via.RIGHT
    await store.refreshStatus()
    await waitFor(() => expect(within(bar).getByTestId('channel')).toHaveTextContent('Bluetooth 2'))
    expect(within(bar).getByTestId('via')).toHaveTextContent('right half')
    mock.selectSlot(7) // slot 8: no channel value, the slot number
    await store.refreshStatus()
    await waitFor(() => expect(within(bar).getByTestId('channel')).toHaveTextContent('Bluetooth 8'))
    // the left half cannot restart / identify the dongle
    expect(screen.getByTestId('identify-0')).toBeDisabled()
  })
})
