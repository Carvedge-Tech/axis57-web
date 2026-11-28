import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('keymap: remap by capture, undo with Ctrl+Z, save', async ({ page }) => {
  await page.goto('/?demo#/keymap')
  await page.getByTestId('key-12').click()
  await expect(page.getByTestId('picker-current')).toHaveText('Caps Lock')

  await page.getByTestId('capture').click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('picker-current')).toHaveText('Escape')
  await expect(page.getByTestId('unsaved-bar')).toContainText('1 unsaved change')

  await page.keyboard.press('Control+z')
  await expect(page.getByTestId('unsaved-bar')).toBeHidden()
  await page.keyboard.press('Control+Shift+z')
  await expect(page.getByTestId('unsaved-bar')).toBeVisible()

  await page.getByTestId('save').click()
  await expect(page.getByText('Keymap saved.')).toBeVisible()
  await expect(page.getByTestId('unsaved-bar')).toBeHidden()

  // the change is on the "device": reload the page state from it
  await page.getByTestId('nav-overview').click()
  await page.getByTestId('nav-keymap').click()
  await expect(page.getByTestId('key-12')).toContainText('Esc')
})

test('keymap: reset to default after confirmation', async ({ page }) => {
  await page.goto('/?demo#/keymap')
  await page.getByTestId('key-12').click()
  await page.getByTestId('tab-modifiers').click()
  await page.getByTestId('opt-k224').click()
  await page.getByTestId('save').click()
  await expect(page.getByTestId('key-12')).toContainText('Ctrl')
  await page.getByTestId('keymap-menu').click()
  await page.getByTestId('reset-keymap').click()
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByText('Default keymap restored.')).toBeVisible()
  await expect(page.getByTestId('key-12')).toContainText('Caps')
})
