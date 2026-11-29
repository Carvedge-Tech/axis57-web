import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('settings: change sleep, record a hotkey, set a profile Mac mode', async ({ page }) => {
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

  // 2.4G and USB follow the Bluetooth profile's Mac mode: no separate switch
  await expect(page.getByTestId('mac-dongle')).toHaveCount(0)
  await page.getByTestId('mac-ble-1').getByRole('radio', { name: 'Mac' }).click()
  await expect(page.getByTestId('mac-ble-1').getByRole('radio', { name: 'Mac' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
})
