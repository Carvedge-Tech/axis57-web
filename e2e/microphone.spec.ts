import { expect, test } from '@playwright/test'

import assistant from '../src/data/assistant.json' with { type: 'json' }

test.use({ locale: 'en-US' })
const version = assistant['linux-amd64'].version

test('mic test in the demo: level moves, record and play back', async ({ page }) => {
  await page.goto('./?demo#/microphone')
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
  await page.goto('./#/microphone')
  const setup = page.getByTestId('mic-setup')
  await expect(setup).toContainText('axis57 Wired')
  await expect(setup).toContainText('axis57 2.4G')
  await expect(setup).toContainText('axis57 BT1')
  for (const [os, input, file] of [
    ['Windows', 'axis57 Bluetooth', 'axis57-mic-Setup.exe'],
    ['macOS', 'axis57 Bluetooth', 'axis57-mic-macos-universal.pkg'],
    ['Linux', 'axis57 Bluetooth', `axis57-mic_${version}-1_amd64.deb`],
  ]) {
    await setup.getByRole('button', { name: os }).click()
    await expect(setup.locator('strong')).toHaveText(input)
    await expect(setup).toContainText('v0.4.3')
    await expect(setup).toContainText('Show legends while holding layer keys')
    await expect(setup).toContainText('v0.4.5')
    await expect(setup).toContainText('v0.4.6')
    await expect(setup).toContainText('v0.5.1')
    await expect(setup).toContainText('v0.5.2')
    await expect(setup).toContainText('v0.5.0')
    await expect(setup).toContainText(`With Assistant v${version} and left firmware v0.5.0`)
    await expect(setup.getByRole('link', { name: /Release notes/ })).toHaveAttribute(
      'href',
      `https://github.com/Carvedge-Tech/axis57-web/releases/tag/mic-v${version}`,
    )
    await expect(setup).toContainText('Settings → Health')
    if (os === 'Windows') await expect(setup).toContainText('CABLE Output')
    const base = 'https://github.com/Carvedge-Tech/axis57-web/releases/download/mic-v' + version + '/'
    await expect(setup).toContainText('v' + version)
    await expect(setup.getByText('SHA-256')).toHaveAttribute('href', base + 'SHA256SUMS')
    await expect(setup).toContainText('AXIS-57 Assistant')
    if (os !== 'Linux') {
      await expect(setup).toContainText('v0.4.0')
      await expect(setup.getByTestId('voice-guide')).toContainText('v0.4.2')
      await expect(setup).toContainText('Preview')
      await expect(setup).not.toContainText('GNOME')
    }
    if (os === 'Windows') {
      await expect(setup).toContainText('Install Driver')
      await setup.getByText(/-2004287478/).click()
      await expect(setup.getByText(/mmsys.cpl/)).toBeVisible()
    } else {
      await expect(setup.locator('details')).toHaveCount(0)
    }
    if (os === 'macOS') await expect(setup).toContainText('Applications')
    if (os === 'Linux') {
      await expect(setup).toContainText('v0.4.2')
      await expect(setup).toContainText('GNOME 46')
      await expect(setup).toContainText('automatically')
      await expect(setup.locator('pre')).toContainText('sudo apt install ./' + file)
      await expect(setup.locator('pre')).toContainText('axis57-mic-tray')
    }
    await expect(setup).not.toContainText(/Start\.(cmd|command)/)
    await expect(setup.locator('a').first()).toHaveAttribute('href', base + file)
  }
})

test('a Mac without WebHID still gets the universal PKG by default', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'hid')
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
    })
  })
  await page.goto('./#/microphone')
  const unsupported = page.getByTestId('unsupported')
  await expect(unsupported).toContainText('download the desktop assistant')
  const setup = unsupported.getByTestId('mic-setup')
  await expect(setup.getByRole('button', { name: 'macOS' })).toHaveAttribute('aria-pressed', 'true')
  await expect(setup.getByRole('link', { name: /Download.*macOS/ })).toHaveAttribute(
    'href',
    `https://github.com/Carvedge-Tech/axis57-web/releases/download/mic-v${version}/axis57-mic-macos-universal.pkg`,
  )
  await expect(setup).toContainText('BlackHole 2ch')
})
