import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('loads the connect page', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByTestId('connect-page')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Connect your AXIS-57' })).toBeVisible()
})

test('switches language and remembers it', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('language-menu').click()
  await page.getByTestId('lang-zh-CN').click()
  await expect(page.getByRole('heading', { name: '连接你的 AXIS-57' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')
  await page.reload()
  await expect(page.getByRole('heading', { name: '连接你的 AXIS-57' })).toBeVisible()
})

test('switches theme', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('theme-menu').click()
  await page.getByTestId('theme-dark').click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByRole('menu')).toHaveCount(0) // closing animation done
  await page.getByTestId('theme-menu').click()
  await page.getByTestId('theme-light').click()
  await expect(page.locator('html')).not.toHaveClass(/dark/)
})

test('opens the incoming page at the top after scrolling another page', async ({ page }) => {
  await page.goto('./?demo#/settings')
  await expect(page.getByTestId('hold-short')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await page.getByTestId('nav-microphone').click()
  await expect(page.getByTestId('mic-setup')).toBeVisible()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
})

test('navigates between pages', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('nav-settings').click()
  await expect(page).toHaveURL(/#\/settings$/)
  // not connected: every device page asks to connect first
  await expect(page.getByTestId('connect-page')).toBeVisible()
})

test('connection help exposes both device names and can be closed', async ({ page }) => {
  await page.goto('./')
  const help = page.getByRole('button', { name: 'Connection help' })
  await expect(help).toHaveAttribute('aria-expanded', 'false')
  await help.click()
  const instructions = page.locator('#connect-help')
  await expect(instructions).toBeVisible()
  await expect(instructions).toContainText('axis57 Wired')
  await expect(instructions).toContainText('axis57 2.4G')
  await expect(instructions).toContainText('Bluetooth')
  await help.click()
  await expect(instructions).toBeHidden()
})

test('collapsing navigation preserves the demo and current page', async ({ page }) => {
  await page.goto('./?demo')
  const menu = page.getByRole('button', { name: 'Toggle sidebar' })
  await expect(page.getByTestId('overview')).toBeVisible()
  await menu.click()
  await expect(page.getByTestId('nav-slots')).toBeHidden()
  await page.getByTestId('dongles').getByRole('link').click()
  await expect(page.getByTestId('slot-1')).toBeVisible()
  await menu.click()
  await expect(page.getByTestId('nav-slots')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('connection-pill')).toHaveText(/Demo/)
})
