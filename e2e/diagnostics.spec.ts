import { test, expect } from '@playwright/test'
test.use({ locale: 'zh-CN' })
test('read, change policy, refresh and export the new snapshot', async ({ page }) => {
  await page.goto('/?demo#/diagnostics')
  await expect(page.getByText('-48 dBm')).toBeVisible()
  await page.getByTestId('nav-settings').click()
  const eco = page.getByRole('radio', { name: '省电' })
  await eco.click()
  await expect(eco).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('nav-diagnostics').click()
  await page.getByRole('button', { name: '刷新' }).click()
  const ready = page.waitForEvent('download')
  await page.getByTestId('export-report').click()
  const file = await ready
  const stream = await file.createReadStream()
  let json = ''
  for await (const chunk of stream) json += chunk
  expect(JSON.parse(json)).toMatchObject({ policy: 2, demo: true, rightRssi: -48 })
})
