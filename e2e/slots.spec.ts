import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('wireless slots: empty slot 9, put slot 6 on an FN key', async ({ page }) => {
  await page.goto('./?demo#/slots')
  await expect(page.getByTestId('slot-10')).toBeVisible()
  await expect(page.getByTestId('slot-4-type')).toHaveText(/2\.4G dongle/)

  await page.getByTestId('slot-9-type').getByRole('radio', { name: 'Empty' }).click()
  await page.getByTestId('confirm-dialog').getByRole('button', { name: 'Change' }).click()
  await expect(page.getByTestId('slot-9-type').getByRole('radio', { name: 'Empty' })).toHaveAttribute(
    'aria-checked',
    'true',
  )

  await page.getByTestId('nav-keymap').click()
  await page.getByTestId('layer-fn').click()
  await page.getByTestId('key-12').click()
  await page.getByTestId('tab-special').click()
  await expect(page.getByTestId('special-slot-9')).toHaveText('–9')
  await expect(page.getByTestId('special-slot-4')).toHaveText('RF4')
  await page.getByTestId('special-slot-6').click()
  await expect(page.getByTestId('picker-current')).toHaveText('BT6')
  await page.getByTestId('save').click()
  await expect(page.getByTestId('unsaved-bar')).toHaveCount(0)
  await expect(page.getByTestId('key-12')).toContainText('BT6')
})

test('wireless slots: pair a new dongle with slot 4', async ({ page }) => {
  await page.goto('./?demo#/slots')
  await page.getByTestId('slot-4-pair').click()
  await page.getByTestId('pair-start').click()
  await expect(page.getByTestId('pair-result')).toHaveText(/Slot 4 now uses this dongle/, { timeout: 10000 })
  await page.getByTestId('pair-close').click()
  await expect(page.getByTestId('slot-4')).toContainText('Paired dongle')
})

test('changing the dongle system keeps its row in place', async ({ page }) => {
  await page.goto('./?demo#/slots')
  const slot = page.getByTestId('slot-4')
  const mac = slot.getByRole('radio', { name: 'Mac' })
  await expect(mac).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await slot.scrollIntoViewIfNeeded()
  const before = await slot.boundingBox()
  await mac.click()
  await expect(mac).toHaveAttribute('aria-checked', 'true')
  const after = await slot.boundingBox()
  expect(after!.y).toBeCloseTo(before!.y, 0)
  await page.getByTestId('nav-keymap').click()
  await expect(page.getByTestId('layout-system').getByRole('radio', { name: 'Mac' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
})
