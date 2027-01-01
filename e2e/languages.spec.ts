import { expect, test } from '@playwright/test'

const CODES = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'de', 'fr', 'es', 'pt-BR', 'ru']
const PAGES = ['', 'keymap', 'slots', 'settings', 'microphone', 'diagnostics', 'firmware', 'guide', 'about']
// an untranslated key shows as e.g. "keymap.title"
const RAW_KEY =
  /\b(app|nav|connect|connection|overview|slots|settings|keymap|mic|setup|diag|firmware|guide|about|errors|keys|common|theme)\.[a-zA-Z]+/

for (const code of CODES) {
  test(`every page in ${code}`, async ({ page }) => {
    await page.addInitScript((c) => localStorage.setItem('axis57.lang', c), code)
    for (const p of PAGES) {
      await page.goto(`./?demo#/${p}`)
      // The previous heading stays visible during the outgoing animation.
      const pageId = p === '' ? 'overview' : p === 'microphone' ? 'mic-page' : p + '-page'
      await expect(page.getByTestId(pageId).locator('h1')).toBeVisible()
      if (p === 'slots') await expect(page.getByTestId('slot-10')).toBeVisible()
      if (p === 'keymap') await expect(page.getByTestId('key-12')).toBeVisible()
      if (p === 'settings') await expect(page.getByTestId('hold-short')).toBeVisible()
      if (p === 'diagnostics') await expect(page.getByTestId('export-report')).toBeEnabled()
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
