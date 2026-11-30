# axis57 web configurator

Configure the axis57 split keyboard in the browser: battery and link status,
settings, keymap, key tester, microphone test and firmware updates. The page
talks over WebHID to a keyboard half on a USB cable ("axis57 Wired") or to the
2.4G dongle ("axis57 2.4G"). The left half owns the configuration and the
keymap; the right half and the dongle relay to it over BLE. Over Bluetooth
alone the page cannot reach the keyboard. No install and no server: the site
is static files and everything runs in the browser.

| Page       | What it does                                                                                                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview   | battery, charging, signal, firmware and settings sync of the dongle and both halves; flash a board's LED to identify it; restart a board into its bootloader                                        |
| Keymap     | edit the four layers on a drawing of the real keyboard; fixed keys (layer keys, mic key, Bluetooth / 2.4G / Mac keys, bootloader layer) are locked; undo / redo, import / export, reset; key tester |
| Settings   | hold times, microphone hotkeys and release delay, Mac mode per Bluetooth profile (2.4G and USB follow the profile), sleep time, LED brightness                                                      |
| Microphone | live level and waveform of the keyboard microphone, 5 s recording and playback                                                                                                                      |
| Guide      | how to connect, the microphone, lights, system keys, sleep, common problems (no keyboard needed)                                                                                                    |
| Firmware   | installed vs. bundled versions; update wizard (restart into the UF2 bootloader, write the file to the drive, check the new version)                                                                 |

Try it without hardware: open the page with `?demo` (or click _Try the demo_).

## Browsers

Desktop Chrome, Edge and other Chromium-based browsers on Windows, macOS and
Linux (WebHID, File System Access). Safari, Firefox and all mobile browsers
lack WebHID; the page detects this and says so. WebHID needs a secure origin:
`https://` or `localhost`.

### Linux

The browser needs access to the keyboard's hidraw node (both halves and the dongle):

```
# /etc/udev/rules.d/70-axis57.rules
KERNEL=="hidraw*", ATTRS{idVendor}=="2fe3", ATTRS{idProduct}=="570[0-4]", MODE="0660", TAG+="uaccess"
```

Then `sudo udevadm control --reload && sudo udevadm trigger` and re-plug the cable or the dongle.

## Development

```bash
nvm use            # Node 22 (.nvmrc)
npm install
npm run dev        # http://localhost:5173 (?demo for the simulated keyboard)
npm test           # Vitest: unit and component tests (jsdom)
npm run test:e2e   # Playwright: builds, serves on :4173, runs Chromium
npm run typecheck && npm run lint && npm run format:check
npm run build      # static site in dist/
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui on Base UI,
Framer Motion, i18next, react-router (hash routing, works on any static host).

### Layout

| Path                            | Content                                                                                                     |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/protocol/`                 | configuration protocol: constants, host codec, device codec (used by the mock), settings ranges             |
| `src/device/`                   | WebHID transport, request client, device store (connect, reconnect, events), mock dongle                    |
| `src/keys/`                     | HID usage tables, fixed-key rules, default keymap, config blob + CRC, editing model and session, key tester |
| `src/firmware/`                 | versions, UF2 checks, manifest, UF2 drive writing, update wizard state                                      |
| `src/audio/`                    | microphone test helpers                                                                                     |
| `src/data/`                     | keyboard geometry and legends, copied from the hardware repo (see its README)                               |
| `src/pages/`, `src/components/` | UI                                                                                                          |

### Keeping in step with the firmware

The protocol is defined in the firmware repository (`axis57-fw`,
`docs/CONFIG_PROTOCOL.md`). Both sides are tested against the same vectors:

```bash
node scripts/sync-vectors.mjs   # copy ../axis57-fw/docs/cfg_vectors.json
```

A test fails when the copy differs from a firmware checkout next to this repo.
Rules mirrored from the firmware (fixed keys, setting ranges, default keymap)
are checked against those vectors; the default configuration's CRC is pinned
on both sides (`src/keys/default-keymap.test.ts`, `tests/user_cfg`).

## Firmware files

The Firmware page offers the images in `public/firmware/` (not in git):

```bash
npm run firmware                       # newest ../axis57-fw/dist/v* release
node scripts/firmware-manifest.mjs DIR # a given release directory
```

This copies the `.uf2` images and writes `manifest.json` (version, target,
hardware id, size, SHA-256). Without it the page says no firmware is attached
and the wizard still accepts a local `.uf2` file.

## Deploying

Any static host works; the site uses relative asset paths and hash routes.
For a sub-path set `BASE_URL` at build time (`BASE_URL=/axis57-web/ npm run build`).

`.github/workflows/pages.yml` builds, tests and publishes to GitHub Pages on
every push to `main` (enable Pages with source _GitHub Actions_). To bundle
firmware there, commit a release directory as `firmware-release/v<version>/`.

## Languages

English, 简体中文, 繁體中文, 日本語, 한국어, Deutsch, Français, Español,
Português (Brasil), Русский. The browser language is used by default; the
choice is remembered. English and Simplified Chinese are the reference
texts. **The other eight are machine-assisted translations and need review by
native speakers** (繁體中文 is converted from 简体中文 with Taiwan phrasing).
`npm test` checks that every language has every string, the same
placeholders and the plural forms it needs; `node scripts/check-locales.mjs`
prints what is missing.

## Not verified on hardware yet

Everything is tested against the simulated dongle, which speaks the protocol
byte for byte (same test vectors as the firmware). Still to try on the real
keyboard:

- Windows: the dongle's new interface layout (bcdDevice 2.00) enumerates
  without a stale driver cache.
- Writing the UF2 file to the NICENANO drive with the File System Access API
  on Windows, macOS and Linux (fallback: download and drag by hand).
- Microphone test with the real `axis57 Keyboard` input on each OS.
