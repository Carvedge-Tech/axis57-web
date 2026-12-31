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

test('navigates between pages', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('nav-settings').click()
  await expect(page).toHaveURL(/#\/settings$/)
  // not connected: every device page asks to connect first
  await expect(page.getByTestId('connect-page')).toBeVisible()
})
