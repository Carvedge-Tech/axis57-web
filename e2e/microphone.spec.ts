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
