import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'

const CHROME =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36'

describe('Guide', () => {
  it('opens without a keyboard and shows every section', async () => {
    await i18n.changeLanguage('en')
    window.location.hash = '#/guide'
    render(<App env={{ hasHid: true, secure: true, userAgent: CHROME }} store={new DeviceStore(null)} />)
    expect(await screen.findByTestId('guide-page')).toBeInTheDocument()
    for (const id of ['channels', 'connect', 'mic', 'lights', 'keys', 'power', 'faq'])
      expect(screen.getByTestId(`guide-${id}`)).toBeInTheDocument()
    expect(screen.getByText('“axis57 Wired”')).toBeInTheDocument()
    // FAQ answers open on click
    const faq = screen.getByTestId('faq-3')
    expect(faq).not.toHaveAttribute('open')
    await userEvent.click(screen.getByText('The dictation app hears nothing'))
    expect(faq).toHaveAttribute('open')
  })
})
