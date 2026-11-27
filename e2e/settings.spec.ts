import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('settings: change sleep, record a hotkey, toggle Mac mode', async ({ page }) => {
  await page.goto('/?demo#/settings')
  await expect(page.getByTestId('hold-short-value')).toHaveText('1.0 s')

  await page.getByTestId('sleep').click()
  await page.getByRole('option', { name: '10 minutes' }).click()
  await expect(page.getByTestId('sleep')).toHaveText(/10 minutes/)

  await page.getByTestId('hotkey-base-record').click()
  await page.keyboard.down('Control')
  await page.keyboard.down('Shift')
  await page.keyboard.press('KeyK')
  await page.keyboard.up('Shift')
  await page.keyboard.up('Control')
  await expect(page.getByTestId('hotkey-base-value')).toHaveText('CtrlShiftK')

  await page.getByTestId('mac-dongle').click()
  await expect(page.getByTestId('mac-dongle')).toHaveAttribute('aria-checked', 'true')

  // values survive a page reload only on a real dongle; the demo restarts
  await page.getByTestId('nav-overview').click()
  await expect(page.getByTestId('overview')).toContainText('On')
})
