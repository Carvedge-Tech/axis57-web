import { expect, test } from '@playwright/test'

const CODES = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR', 'ru']
const PAGES = ['', 'keymap', 'settings', 'microphone', 'diagnostics', 'firmware', 'about']
// an untranslated key shows as e.g. "keymap.title"
const RAW_KEY =
  /\b(app|nav|connect|connection|overview|settings|keymap|mic|diag|firmware|about|errors|keys|common|theme)\.[a-zA-Z]+/

for (const code of CODES) {
  test(`every page in ${code}`, async ({ page }) => {
    await page.addInitScript((c) => localStorage.setItem('axis57.lang', c), code)
    for (const p of PAGES) {
      await page.goto(`./?demo#/${p}`)
      await expect(page.locator('main h1')).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      const text = await page.locator('body').innerText()
      expect(text, `${code} /${p}`).not.toMatch(RAW_KEY)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(0)
    }
  })
}

test('language menu lists all ten', async ({ page }) => {
  await page.goto('./')
  await page.getByTestId('language-menu').click()
  for (const c of CODES) await expect(page.getByTestId(`lang-${c}`)).toBeVisible()
  await page.getByTestId('lang-ja').click()
  await expect(page.getByRole('heading', { name: 'AXIS-57 を接続' })).toBeVisible()
})
