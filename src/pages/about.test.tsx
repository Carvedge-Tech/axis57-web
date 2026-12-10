import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'

const CHROME =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36'

describe('About', () => {
  it('shows the product name and the maker', async () => {
    await i18n.changeLanguage('zh-CN')
    window.location.hash = '#/about'
    render(<App env={{ hasHid: true, secure: true, userAgent: CHROME }} store={new DeviceStore(null)} />)
    expect(await screen.findByTestId('about-maker')).toHaveTextContent('边刻科技')
    expect(screen.getAllByText('AXIS-57').length).toBeGreaterThan(0)
    await i18n.changeLanguage('en')
  })
})
