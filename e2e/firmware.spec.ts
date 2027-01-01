import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'

test.use({ locale: 'en-US' })

let imageSha256 = ''

/** A tiny valid keyboard-half UF2 (same layout as src/firmware/uf2.ts makeUf2). */
function uf2(n: number, start = 0x26000, family = 2913282112): Buffer {
  const b = Buffer.alloc(n * 512)
  for (let i = 0; i < n; i++) {
    const o = i * 512
    b.writeUInt32LE(0x0a324655, o)
    b.writeUInt32LE(0x9e5d5157, o + 4)
    b.writeUInt32LE(0x2000, o + 8)
    b.writeUInt32LE(start + 256 * i, o + 12)
    b.writeUInt32LE(256, o + 16)
    b.writeUInt32LE(i, o + 20)
    b.writeUInt32LE(n, o + 24)
    b.writeUInt32LE(family, o + 28)
    b.writeUInt32LE(0x0ab16f30, o + 508)
  }
  return b
}

test.beforeEach(async ({ page }) => {
  const halfImage = uf2(16)
  const dongleImage = uf2(16, 0x1000, 1646171002)
  imageSha256 = createHash('sha256').update(halfImage).digest('hex')
  const files = ['dongle', 'left', 'right'].map((t, i) => {
    const image = i === 0 ? dongleImage : halfImage
    return {
      target: t,
      hw: [4, 16, 17][i],
      name: `axis57-${t}-v0.3.0.uf2`,
      size: image.length,
      sha256: createHash('sha256').update(image).digest('hex'),
    }
  })
  await page.route('**/firmware/manifest.json', (r) =>
    r.fulfill({ json: { version: 'v0.3.0', date: '2026-11-28', files } }),
  )
  await page.route('**/firmware/*.uf2', (r) => {
    const image = r.request().url().includes('axis57-dongle-') ? dongleImage : halfImage
    return r.fulfill({ body: image, contentType: 'application/octet-stream' })
  })
})

test('firmware: update the board on USB (the dongle) in the demo', async ({ page }) => {
  await page.goto('./?demo#/firmware')
  await expect(page.getByTestId('fw-row-2')).toHaveCount(0)
  await expect(page.getByTestId('fw-state-0')).toHaveText('v0.3.0 recommended')
  const download = page.getByTestId('fw-download-axis57-left-v0.3.0.uf2')
  await expect(download).toHaveAttribute(
    'href',
    (process.env.BASE_URL ?? '/') + 'firmware/axis57-left-v0.3.0.uf2',
  )
  await expect(page.getByTestId('fw-sha256-axis57-left-v0.3.0.uf2')).toHaveText(imageSha256)
  await expect(page.getByTestId('fw-release-page')).toHaveAttribute(
    'href',
    'https://github.com/Carvedge-Tech/axis57-web/releases/tag/firmware-latest',
  )
  await page.getByTestId('fw-update-0').click()
  await expect(page.getByTestId('fw-use-bundled')).toContainText('v0.3.0')
  await page.getByTestId('fw-next').click()
  await expect(page.getByRole('dialog')).not.toContainText('#1 + #2')
  await page.getByTestId('fw-boot').click()
  await page.getByTestId('fw-pick-drive').click()
  await expect(page.getByTestId('fw-done')).toHaveAttribute('data-result', 'ok', { timeout: 8000 })
  await page.getByTestId('fw-close').click()
  await expect(page.getByTestId('fw-state-0')).toHaveText('up to date')
})

test('rejects a right-half file in the left-half installer', async ({ page }) => {
  await page.goto('./?demo#/firmware')
  await page
    .getByTestId('fw-file-axis57-left-v0.3.0.uf2')
    .getByRole('button', { name: /Install/ })
    .click()
  const next = page.getByTestId('fw-next')
  await expect(next).toBeEnabled()
  await page
    .getByTestId('fw-file')
    .setInputFiles({ name: 'axis57-right-v0.3.0.uf2', mimeType: 'application/octet-stream', buffer: uf2(16) })
  await expect(page.getByRole('alert')).toContainText('Left half')
  await expect(next).toBeDisabled()
})

test('manual installation only shows the boot shortcut for a keyboard half', async ({ page }) => {
  for (const target of ['dongle', 'left', 'right']) {
    await page.goto('./?demo#/firmware')
    await page
      .getByTestId(`fw-file-axis57-${target}-v0.3.0.uf2`)
      .getByRole('button', { name: /Install/ })
      .click()
    await page.getByTestId('fw-next').click()
    const dialog = page.getByRole('dialog')
    await expect(dialog.getByTestId('fw-skip-boot')).toBeVisible()
    if (target === 'dongle') {
      await expect(dialog).toContainText('axis57 2.4G')
      await expect(dialog).not.toContainText('#1 + #2')
    } else {
      await expect(dialog).toContainText('#1 + #2')
    }
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
  }
})
