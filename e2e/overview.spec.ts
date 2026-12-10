import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('demo: connect, overview, identify, disconnect', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('demo-button').click()
  await expect(page.getByTestId('overview')).toBeVisible()
  await expect(page.getByTestId('connection-pill')).toHaveText(/Demo/)
  await expect(page.getByTestId('half-0')).toContainText('Connected')
  await expect(page.getByTestId('dongle-version')).toHaveText('v0.2.0')
  // the connected dongle sits right of the two halves
  await expect(page.getByTestId('dongles')).toBeVisible()
  const [l, d] = await Promise.all([
    page.getByTestId('half-1').boundingBox(),
    page.getByTestId('dongles').boundingBox(),
  ])
  expect(d!.x).toBeGreaterThan(l!.x)
  await page.getByTestId('identify-1').click()
  await page.getByTestId('disconnect').click()
  await expect(page.getByTestId('connect-page')).toBeVisible()
})

test('bootloader asks for confirmation', async ({ page }) => {
  await page.goto('/?demo')
  await page.getByTestId('more-0').click()
  await page.getByTestId('bootloader-0').click()
  await expect(page.getByTestId('confirm-dialog')).toContainText('bootloader')
  await page.getByTestId('confirm-ok').click()
  // the demo dongle reboots and comes back by itself
  await expect(page.getByTestId('reconnecting')).toBeVisible()
  await expect(page.getByTestId('overview')).toBeVisible({ timeout: 5000 })
})
