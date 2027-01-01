import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import { Via } from '@/protocol/constants'

it('refreshes after changing slots and stops exporting stale readings on failure', async () => {
  await i18n.changeLanguage('en')
  window.location.hash = '#/diagnostics'
  const store = new DeviceStore(null)
  render(<App env={{ hasHid: true, secure: true, userAgent: 'Chrome' }} store={store} />)
  await store.connectDemo({ latency: 1, via: Via.LEFT })
  const download = await screen.findByTestId('export-report')
  await waitFor(() => expect(download).toBeEnabled())
  const mock = store.mock!
  mock.selectSlot(7)
  await screen.findByText(/Bluetooth 8/)
  mock.failNext = { cmd: 'GET_DIAGNOSTICS', status: 'OFFLINE' }
  await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByRole('alert')
  expect(screen.queryByText(/Bluetooth 8/)).toBeNull()
  expect(download).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await waitFor(() => expect(download).toBeEnabled())
  await store.disconnect()
})
