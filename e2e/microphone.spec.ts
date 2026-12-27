import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('mic test in the demo: level moves, record and play back', async ({ page }) => {
  await page.goto('/?demo#/microphone')
  await page.getByTestId('mic-start').click()
  await expect(page.getByTestId('level-view')).toHaveAttribute('data-active', 'true')
  await expect(page.getByTestId('mic-left')).toContainText('s left')
  // the synthetic voice lights some of the meter
  await expect(page.locator('[data-seg][data-on="1"]').first()).toBeAttached()

  await page.getByTestId('mic-record').click()
  await expect(page.getByTestId('mic-record')).toContainText('Recording')
  await expect(page.getByTestId('mic-clip')).toBeAttached({ timeout: 8000 })

  await page.getByTestId('mic-stop').click()
  await expect(page.getByTestId('mic-start')).toBeVisible()
})

test('microphone software is accessible without HID pairing', async ({ page }) => {
  await page.goto('/#/microphone')
  const setup = page.getByTestId('mic-setup')
  for (const [os, input, file] of [
    ['Windows', 'CABLE Output', 'axis57-mic-windows.zip'],
    ['macOS', 'BlackHole 2ch', 'axis57-mic-macos.zip'],
    ['Linux', 'axis57 Bluetooth', 'axis57-mic_0.1.1_amd64.deb'],
  ]) {
    await setup.getByRole('button', { name: os }).click()
    await expect(setup.locator('strong')).toHaveText(input)
    await expect(setup.locator('a').first()).toHaveAttribute(
      'href',
      'https://github.com/Carvedge-Tech/axis57-web/releases/download/mic-v0.1.1/' + file,
    )
  }
})
