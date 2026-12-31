import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('settings: change sleep, record a hotkey', async ({ page }) => {
  await page.goto('./?demo#/settings')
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

  await page.getByTestId('mic-exit').getByRole('radio', { name: 'Any other key' }).click()
  await expect(page.getByTestId('mic-exit').getByRole('radio', { name: 'Any other key' })).toHaveAttribute(
    'aria-checked',
    'true',
  )
  await page.getByTestId('mic-effect').getByRole('radio', { name: 'Rainbow' }).click()
  await expect(page.getByTestId('mic-rainbow')).toBeVisible()
  await page.getByTestId('mic-effect').getByRole('radio', { name: 'Two colours' }).click()
  await page.getByLabel('First colour HEX').fill('#FF0000')
  await page.getByLabel('Second colour HEX').fill('#0000FF')
  await expect(page.getByTestId('mic-blink-value')).toHaveText('500 ms')
  await expect(page.getByTestId('mic-led-preview').locator('span')).toHaveCount(2)

  // System selection belongs to the wireless slots page.
  await expect(page.getByTestId('mac-dongle')).toHaveCount(0)
  await expect(page.getByTestId('mac-ble-1')).toHaveCount(0)
})

test('brightness stays green with a glow while microphone effects change', async ({ page }) => {
  await page.goto('./?demo#/settings')
  const pin = page.getByTestId('brightness-pin')
  await expect(pin).toHaveCSS('width', '8px')
  await expect(pin).toHaveCSS('height', '8px')
  await expect(pin).toHaveCSS('background-color', 'rgb(34, 197, 94)')
  await page.getByLabel('First colour HEX').fill('#FF0000')
  await expect(pin).toHaveCSS('background-color', 'rgb(34, 197, 94)')
  await expect(pin).not.toHaveCSS('box-shadow', 'none')
  const slider = page.getByTestId('led').locator('input[type=range]')
  await slider.press('End')
  await expect(pin).toHaveCSS('opacity', '1')
  await slider.press('Home')
  await expect(pin).toHaveCSS('opacity', '0.46')
  await expect(pin).toHaveCSS('background-color', 'rgb(34, 197, 94)')

  for (const name of ['Rainbow', 'Two colours']) {
    const mode = page.getByTestId('mic-effect').getByRole('radio', { name })
    await mode.click()
    await expect(mode).toHaveAttribute('aria-checked', 'true')
    const colors = () =>
      page
        .locator('[data-led] i')
        .evaluateAll((nodes) => nodes.map((node) => getComputedStyle(node).backgroundColor))
    await expect(page.locator('[data-led] i')).toHaveCount(2)
    const [first] = await colors()
    // Sample several times per 500 ms dwell. One-second polls can miss every other colour.
    await expect
      .poll(
        async () => {
          const current = await colors()
          return current.length === 2 && current[0] !== first && new Set(current).size === 1
        },
        { intervals: [90, 120, 150] },
      )
      .toBe(true)
    await expect(pin).toHaveCSS('background-color', 'rgb(34, 197, 94)')
  }
})
