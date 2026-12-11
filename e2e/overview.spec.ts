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

// Opacity of the first and the last cap of a sweep, read every frame.
const peakOpacity = (sel: string) =>
  `new Promise((done) => {
    const peak = [0, 0]
    const t0 = performance.now()
    const f = () => {
      const r = document.querySelectorAll(${JSON.stringify(sel)})
      if (r.length) [r[0], r[r.length - 1]].forEach((e, i) => (peak[i] = Math.max(peak[i], +getComputedStyle(e).opacity)))
      if (performance.now() - t0 < 2500) requestAnimationFrame(f)
      else done(peak)
    }
    f()
  })`

test('identify sends a light across the half', async ({ page }) => {
  await page.goto('/?demo')
  await expect(page.getByTestId('half-0')).toContainText('Connected')
  await page.getByTestId('identify-1').click()
  const peak = (await page.evaluate(
    peakOpacity('[data-testid=half-0] [data-testid=half-sweep] rect'),
  )) as number[]
  expect(Math.min(...peak)).toBeGreaterThan(0.3)
})

test('the connect page art sweeps', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('keyboard-art')).toBeVisible()
  const peak = (await page.evaluate(
    peakOpacity('[data-testid=keyboard-art] [data-testid=mic-slot]'),
  )) as number[]
  expect(peak[0]).toBeGreaterThan(0.6) // resting 0.4, lit 0.85
})

test('demo: the overview shows the keys held live', async ({ page }) => {
  await page.goto('/?demo')
  await expect(page.getByTestId('half-0')).toContainText('Connected')
  // A sits on the left half, home row
  const a = page.locator('[data-testid=half-art-L] [data-down]')
  await expect(a).toHaveCount(0)
  await page.keyboard.down('KeyA')
  await expect(a).toHaveCount(1)
  await page.keyboard.up('KeyA')
  await expect(a).toHaveCount(0)
})

test('connecting: the halves fly from the connect page into the cards and greet', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  const art = page.getByTestId('keyboard-art').getByTestId('half-art-L')
  await expect(art).toBeVisible()
  const from = (await art.boundingBox())!
  await page.getByTestId('demo-button').click()
  const half = page.getByTestId('half-0').getByTestId('half-art-L')
  await expect(half).toBeVisible()
  // first frames: still near the connect page; then in the card
  const early = (await half.boundingBox())!
  await page.waitForTimeout(900)
  const end = (await half.boundingBox())!
  expect(Math.abs(early.y - from.y)).toBeLessThan(Math.abs(end.y - from.y))
  await expect(page.getByTestId('half-0').getByTestId('half-greet')).toHaveCount(1)
  expect(errors).toEqual([])
})
