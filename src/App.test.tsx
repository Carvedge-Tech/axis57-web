import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { App } from './App'

const CHROME =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36'

describe('App', () => {
  it('shows the connect page on a supported browser', async () => {
    await i18n.changeLanguage('en')
    render(<App env={{ hasHid: true, secure: true, userAgent: CHROME }} />)
    expect(screen.getByTestId('connect-page')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Connect your AXIS-57' })).toBeInTheDocument()
  })

  it('shows the unsupported page without WebHID', async () => {
    await i18n.changeLanguage('zh-CN')
    render(<App env={{ hasHid: false, secure: true, userAgent: 'Firefox' }} />)
    expect(screen.getByTestId('unsupported')).toBeInTheDocument()
    expect(screen.getByText('这个浏览器无法连接键盘')).toBeInTheDocument()
  })
})
