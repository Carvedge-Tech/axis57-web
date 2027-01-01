import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

test('keymap: remap by capture, undo with Ctrl+Z, save', async ({ page }) => {
  await page.goto('./?demo#/keymap')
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
  await page.goto('./?demo#/keymap')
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

test('key tester in the demo: the computer keyboard plays the axis57', async ({ page }) => {
  await page.goto('./?demo#/keymap')
  await page.getByTestId('key-tester').click()
  await expect(page.getByTestId('tester-bar')).toBeVisible()
  await page.keyboard.down('KeyQ')
  await expect(page.getByTestId('key-7')).toHaveAttribute('data-down', '')
  await page.keyboard.up('KeyQ')
  await expect(page.getByTestId('key-7')).not.toHaveAttribute('data-down', '')
  await expect(page.getByTestId('tester-count')).toHaveText('1 of 57 keys tested')
})

test('both halves fit narrow windows and stay side by side on desktop', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('./?demo#/keymap')
  const keyboard = page.getByTestId('keyboard')
  const left = page.getByTestId('key-0')
  const right = page.getByTestId('key-30') // outer top corner, opposite Esc
  await expect(right).toBeVisible()
  await expect(keyboard.locator('button')).toHaveCount(57)
  for (const width of [390, 768, 1360]) {
    await page.setViewportSize({ width, height: 800 })
    await expect
      .poll(async () => {
        const a = await left.boundingBox()
        const b = await right.boundingBox()
        if (!a || !b || b.x + b.width > width || a.x < 0) return false
        return width === 1360 ? b.x > a.x + a.width && Math.abs(a.y - b.y) < 2 : b.y > a.y + a.height
      })
      .toBe(true)
    expect(await keyboard.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  }
})

test('two layouts keep separate changes', async ({ page }) => {
  await page.goto('./?demo#/keymap')
  const layouts = page.getByTestId('layout-system')
  const mac = layouts.getByRole('radio', { name: 'Mac' })
  await mac.click()
  for (const [symbol, name] of [
    ['⌘', 'Cmd'],
    ['⌥', 'Opt'],
    ['⌃', 'Ctrl'],
  ]) {
    await expect(page.locator('[data-pos]').filter({ hasText: symbol })).toContainText(name)
  }
  await page.getByTestId('key-12').click()
  await page.getByTestId('capture').click()
  await page.keyboard.press('z')
  await page.getByTestId('save').click()
  await expect(page.getByTestId('unsaved-bar')).toHaveCount(0)
  await layouts.getByRole('radio', { name: 'PC' }).click()
  await expect(page.locator('[data-pos]').filter({ hasText: 'Win' }).locator('svg')).toBeVisible()
  await expect(page.getByTestId('key-12')).not.toContainText('Z')
  await mac.click()
  await expect(page.getByTestId('key-12')).toContainText('Z')
})

test('printed shift pairs, plain captions and dedicated symbols match their bindings', async ({ page }) => {
  await page.goto('./?demo#/keymap')
  const cap = (pos: number) => page.getByTestId('key-' + pos)
  await expect(cap(1)).toHaveText('!1')
  await expect(cap(35)).toHaveText('^6')
  await expect(cap(43)).toHaveText(':;')
  for (const pos of [0, 25, 27, 28]) await expect(cap(pos).locator('svg')).toHaveCount(0)
  for (const [pos, name] of [
    [6, 'Tab'],
    [12, 'Caps'],
    [18, 'Shift'],
    [57, 'Bksp'],
    [58, 'Enter'],
  ] as const) {
    await expect(cap(pos)).toHaveText(name)
    await expect(cap(pos).locator('svg')).toBeVisible()
  }
  await cap(12).click()
  await expect(page.getByTestId('opt-k30')).toHaveText('!1')
  await expect(page.getByTestId('opt-k42')).toHaveText('Bksp')
  await page.getByTestId('layer-fn').click()
  await expect(cap(47)).toHaveText('{')
  await expect(cap(43)).toHaveText('}')
  await expect(cap(51)).toHaveText('+')
  await expect(cap(40)).toHaveText('[')
  await expect(cap(48)).toHaveText('Del')
  await page.getByTestId('layer-sys').click()
  await expect(cap(43)).toHaveText('*')
  await expect(cap(40)).toHaveText('7')
  await expect(cap(9)).toHaveText('Home')
})

test('reread keeps edits on cancel, then restores saved keys without writing', async ({ page }) => {
  await page.goto('./?demo#/keymap')
  const read = page.getByTestId('read-keymap')
  await page.getByTestId('key-12').click()
  await page.getByTestId('capture').click()
  await page.keyboard.press('Escape')
  await page.getByTestId('save').click()
  await expect(page.getByTestId('unsaved-bar')).toBeHidden()
  await page.getByTestId('capture').click()
  await page.keyboard.press('KeyQ')
  await read.click()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('unsaved-bar')).toBeVisible()
  await read.click()
  await page.getByTestId('confirm-ok').click()
  await expect(page.getByTestId('key-12')).toContainText('Esc')
  await expect(page.getByTestId('unsaved-bar')).toBeHidden()
  await page.getByTestId('key-tester').click()
  await expect(read).toBeDisabled()
})

test('backup restore confirms the changes, downloads the previous layout and reads back the result', async ({
  page,
}) => {
  await page.goto('./?demo#/keymap')
  await expect(page.getByTestId('layout-system')).toBeVisible()
  await page.getByTestId('keymap-menu').click()
  const downloaded = page.waitForEvent('download')
  await page.getByTestId('backup').click()
  const backup = await downloaded
  expect(backup.suggestedFilename()).toBe('axis57-backup.json')
  await page.getByTestId('key-12').click()
  await page.getByTestId('capture').click()
  await page.keyboard.press('z')
  await page.getByTestId('save').click()
  await expect(page.getByTestId('unsaved-bar')).toHaveCount(0)
  await expect(page.getByTestId('key-12')).toContainText('Z')
  await page.getByTestId('restore-file').setInputFiles(await backup.path())
  await expect(page.getByTestId('confirm-dialog')).toContainText('PC keys 1')
  const old = page.waitForEvent('download')
  await page.getByTestId('confirm-ok').click()
  expect((await old).suggestedFilename()).toBe('axis57-before-restore.json')
  await expect(page.getByText('Configuration restored and verified.')).toBeVisible({ timeout: 15000 })
  await expect(page.getByTestId('key-12')).not.toContainText('Z')
})
