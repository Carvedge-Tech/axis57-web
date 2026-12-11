import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import { DeviceStore } from '@/device/store'
import i18n from '@/i18n'

const CHROME =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36'

describe('AnimatedRoutes', () => {
  it('replaces the page when the route changes', async () => {
    await i18n.changeLanguage('en')
    const store = new DeviceStore(null)
    render(<App env={{ hasHid: true, secure: true, userAgent: CHROME }} store={store} />)
    await store.connectDemo({ latency: 1 })
    await screen.findByTestId('overview')

    await userEvent.click(screen.getByRole('link', { name: 'About' }))
    expect(await screen.findByTestId('about-maker')).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByTestId('overview')).not.toBeInTheDocument())
    expect(screen.getAllByTestId('page')).toHaveLength(1)
  })
})
