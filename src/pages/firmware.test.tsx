import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { App } from '@/App'
import i18n from '@/i18n'
import { DeviceStore } from '@/device/store'
import { Via } from '@/protocol/constants'
import { sha256Hex, type FwManifest } from '@/firmware/manifest'
import { DONGLE_FAMILY, makeUf2 } from '@/firmware/uf2'
import { firmwareUpdater } from '@/firmware/updater'

const env = {
  hasHid: true,
  secure: true,
  userAgent:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0 Safari/537.36',
}

const HALF_IMG = makeUf2(8)
const DONGLE_IMG = makeUf2(8, 0x1000, DONGLE_FAMILY)

async function serve(version = 'v0.3.0', changes?: FwManifest['changes'], rightRecommended?: string) {
  const halfSha = await sha256Hex(HALF_IMG)
  const dongleSha = await sha256Hex(DONGLE_IMG)
  const files = [
    {
      target: 'dongle',
      hw: 4,
      name: `axis57-dongle-${version}.uf2`,
      size: DONGLE_IMG.length,
      sha256: dongleSha,
    },
    {
      target: 'left',
      hw: 16,
      name: `axis57-left-${version}.uf2`,
      size: HALF_IMG.length,
      sha256: halfSha,
    },
    {
      target: 'right',
      hw: 17,
      recommended: rightRecommended,
      name: `axis57-right-${version}.uf2`,
      size: HALF_IMG.length,
      sha256: halfSha,
    },
  ]
  const m: FwManifest = { version, changes, date: '2026-11-28', files: files as FwManifest['files'] }
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('manifest.json')) return { ok: true, json: async () => m } as Response
    if (url.endsWith('.uf2')) {
      const image = url.includes('axis57-dongle-') ? DONGLE_IMG : HALF_IMG
      return { ok: true, arrayBuffer: async () => image.slice().buffer } as Response
    }
    return { ok: false, status: 404 } as Response
  })
  return halfSha
}

async function open(connect = true, via?: number, oldHalves = false) {
  await i18n.changeLanguage('en')
  window.location.hash = '#/firmware'
  const store = new DeviceStore(null)
  render(<App env={env} store={store} />)
  if (connect) await store.connectDemo({ latency: 0, via, oldHalves })
  await screen.findByTestId('firmware-page')
  return { store, mock: store.mock }
}

afterEach(() => vi.unstubAllGlobals())

describe('Firmware page', () => {
  it('shows the current fix before connection and expands older notes on demand', async () => {
    await serve('v0.3.8', [
      { version: 'v0.3.8', en: 'Update both halves', zh: '升级左右手' },
      { version: 'v0.3.7', en: 'Mac layouts', zh: 'Mac 键位' },
    ])
    await open(false)
    const box = await screen.findByTestId('fw-changes')
    expect(box).toHaveTextContent('Update both halves')
    const history = box.querySelector('details')!
    expect(history.open).toBe(false)
    await userEvent.click(within(box).getByText('Previous releases'))
    expect(history.open).toBe(true)
    expect(history).toHaveTextContent('Mac layouts')
  })

  it('shows installed versions against the bundled release', async () => {
    await serve()
    await open()
    expect(await screen.findByTestId('fw-latest')).toHaveTextContent('Latest: v0.3.0')
    expect(screen.getByTestId('fw-version-0')).toHaveTextContent('v0.2.0')
    expect(screen.getByTestId('fw-state-0')).toHaveTextContent('v0.3.0 recommended')
  })

  it('offers a newer right-half image without labelling the installed minimum as current', async () => {
    await serve('v0.5.5', undefined, 'v0.2.0')
    await open(true, Via.RIGHT)
    expect(await screen.findByTestId('fw-version-2')).toHaveTextContent('v0.2.0')
    expect(screen.getByTestId('fw-state-2')).toHaveTextContent('Optional update to v0.5.5')
    await userEvent.click(screen.getByTestId('fw-update-2'))
    expect(await screen.findByTestId('fw-use-bundled')).toHaveTextContent('axis57-right-v0.5.5.uf2')
  })

  it('uses a neutral install action when the USB board has no reported version', async () => {
    await serve()
    await open(true, Via.RIGHT, true)
    expect(await screen.findByTestId('fw-version-2')).toHaveTextContent('not reported')
    expect(screen.getByTestId('fw-state-2')).toBeEmptyDOMElement()
    expect(screen.getByTestId('fw-update-2')).toHaveTextContent('Install')
    expect(screen.getByTestId('fw-row-2')).not.toHaveTextContent(/rev B/i)
  })

  it('requires explicit selection before installing an older bundle', async () => {
    await serve('v0.1.0')
    await open(true, Via.RIGHT)
    expect(await screen.findByTestId('fw-state-2')).toHaveTextContent('newer than v0.1.0')
    await userEvent.click(screen.getByTestId('fw-update-2'))
    expect(await screen.findByTestId('fw-next')).toBeDisabled()
    await userEvent.click(screen.getByTestId('fw-use-bundled'))
    await waitFor(() => expect(screen.getByTestId('fw-next')).toBeEnabled())
  })

  it('updates the dongle end to end (demo drive)', async () => {
    await serve()
    const { store } = await open()
    await screen.findByText('Latest: v0.3.0 (2026-11-28)')
    await userEvent.click(screen.getByTestId('fw-update-0'))
    const dlg = await screen.findByTestId('fw-dialog')
    await waitFor(() => expect(within(dlg).getByTestId('fw-next')).toBeEnabled())
    await userEvent.click(within(dlg).getByTestId('fw-next'))
    await userEvent.click(within(dlg).getByTestId('fw-boot'))
    await within(dlg).findByTestId('fw-pick-drive')
    // the page stays while the dongle is away
    expect(store.getSnapshot().conn).toBe('reconnecting')
    await userEvent.click(within(dlg).getByTestId('fw-pick-drive'))
    const done = await within(dlg).findByTestId('fw-done', {}, { timeout: 4000 })
    expect(done).toHaveAttribute('data-result', 'ok')
    expect(done).toHaveTextContent('The 2.4G dongle now runs v0.3.0.')
    await userEvent.click(within(dlg).getByTestId('fw-close'))
    await waitFor(() => expect(screen.getByTestId('fw-state-0')).toHaveTextContent('up to date'))
  })

  it('lists only the board on USB: the dongle', async () => {
    await serve()
    await open()
    expect(await screen.findByTestId('fw-row-0')).toBeInTheDocument()
    expect(screen.queryByTestId('fw-row-1')).toBeNull()
    expect(screen.queryByTestId('fw-row-2')).toBeNull()
    expect(screen.getByTestId('fw-usb-only')).toBeInTheDocument()
  })

  it('the right half alone on USB can be updated', async () => {
    await serve()
    await open(true, 1)
    expect(await screen.findByTestId('fw-row-2')).toBeInTheDocument()
    expect(screen.queryByTestId('fw-row-0')).toBeNull()
    expect(screen.queryByTestId('fw-row-1')).toBeNull()
    await waitFor(() => expect(screen.getByTestId('fw-update-2')).toBeEnabled())
  })

  it('rejects a wrong local file', async () => {
    await serve()
    await open()
    await userEvent.click(screen.getByTestId('fw-update-0'))
    const input = await screen.findByTestId('fw-file')
    await userEvent.upload(input, new File([new Uint8Array(512)], 'notes.uf2'))
    expect(await screen.findByText('This is not a UF2 file.')).toBeInTheDocument()
  })

  it('without a dongle lists the files for installing by hand', async () => {
    await serve()
    const { store } = await open(false)
    expect(await screen.findByTestId('fw-file-axis57-left-v0.3.0.uf2')).toBeInTheDocument()
    expect(
      screen.getByText(/Connect the device to update via USB.*grant access in the browser/),
    ).toBeInTheDocument()
    expect(firmwareUpdater(store).getSnapshot().open).toBe(false)
  })

  it('shows verified direct downloads and the public fallback release', async () => {
    const sha = await serve()
    await open(false)
    const name = 'axis57-left-v0.3.0.uf2'
    const row = await screen.findByTestId(`fw-file-${name}`)
    expect(within(row).getByTestId(`fw-sha256-${name}`)).toHaveTextContent(sha)
    expect(within(row).getByTestId(`fw-download-${name}`)).toHaveAttribute('href', `/firmware/${name}`)
    expect(screen.getByTestId('fw-release-page')).toHaveAttribute(
      'href',
      'https://github.com/Carvedge-Tech/axis57-web/releases/tag/firmware-latest',
    )
  })

  it('says when the site has no firmware', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: false, status: 404 }) as Response)
    await open()
    expect(await screen.findByTestId('fw-latest')).toHaveTextContent('No firmware attached')
    expect(screen.getByTestId('fw-release-page')).toBeInTheDocument()
  })
})
