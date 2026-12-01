import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('wireless slots: empty slot 9, put slot 6 on an FN key', async ({ page }) => {
  await page.goto('/?demo#/slots')
  await expect(page.getByTestId('slot-10')).toBeVisible()
  await expect(page.getByTestId('slot-4-type')).toHaveText(/2\.4G dongle/)

  await page.getByTestId('slot-9-type').click()
  await page.getByRole('option', { name: 'Empty' }).click()
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'Change' }).click()
  await expect(page.getByTestId('slot-9-type')).toHaveText(/Empty/)

  await page.getByTestId('nav-keymap').click()
  await page.getByTestId('layer-fn').click()
  await page.getByTestId('key-12').click()
  await page.getByTestId('tab-special').click()
  await page.getByTestId('special-slot-6').click()
  await page.getByTestId('save').click()
  await expect(page.getByTestId('unsaved-bar')).toHaveCount(0)
  await expect(page.getByTestId('key-12')).toContainText('BT6')
})

test('wireless slots: pair a new dongle with slot 4', async ({ page }) => {
  await page.goto('/?demo#/slots')
  await page.getByTestId('slot-4-pair').click()
  await page.getByTestId('pair-start').click()
  await expect(page.getByTestId('pair-result')).toHaveText(/Slot 4 now uses this dongle/, { timeout: 10000 })
  await page.getByTestId('pair-close').click()
  await expect(page.getByTestId('slot-4')).toContainText('Paired dongle')
})
