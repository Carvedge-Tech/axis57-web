# axis57 web configurator

Configure the axis57 split keyboard in the browser: battery and link status,
settings, keymap, key tester, microphone test and firmware updates. The page
talks over WebHID to a keyboard half on a USB cable ("axis57 Wired") or to the
2.4G dongle ("axis57 2.4G"). The left half owns the configuration and the
keymap; the right half and the dongle relay to it over BLE. Over Bluetooth
alone the page cannot reach the keyboard. No install and no server: the site
is static files and everything runs in the browser.

| Page        | What it does                                                                                                                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview    | battery, charging, signal, firmware and settings sync of the dongle and both halves; flash a board's LED to identify it                                                                             |
| Keymap      | edit the four layers on a drawing of the real keyboard; fixed keys (layer keys, mic key, Bluetooth / 2.4G / Mac keys, bootloader layer) are locked; undo / redo, import / export, reset; key tester |
| Settings    | hold times, microphone hotkeys/release delay/tap-exit behavior and solid/rainbow/two-colour microphone light, wireless policy, sleep time, LED brightness                                           |
| Microphone  | live level and waveform of the keyboard microphone, 5 s recording and playback                                                                                                                      |
| Diagnostics | inspect input queues, wireless links and reset causes, view the radio policy and export a local JSON report                                                                                         |
| Guide       | how to connect, the microphone, lights, system keys, sleep, common problems (no keyboard needed)                                                                                                    |
| Firmware    | installed vs. bundled versions; update wizard (restart into the UF2 bootloader, write the file to the drive, check the new version)                                                                 |

Firmware supporting two layouts stores four layers each for PC and Mac.
Choose the layout to edit in Keymap and assign it per slot in Wireless slots.
Only Bluetooth slots support automatic detection. Selecting Bluetooth closes
the previous dongle configuration session. Connect a half by USB to inspect
a Bluetooth session.

On firmware v0.3.6, open Diagnostics and refresh the report before restarting
if typing slows down. The counters cover the current left controller uptime.
The report excludes hardware identifiers, key bindings and typed input.

Unsaved keymap changes are kept in the current tab when the left controller
has a valid device ID. After a reconnect, review the draft before saving it.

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

For local development, the Firmware page uses verified images in
`public/firmware/` (not in git):

```bash
npm run firmware                       # newest formal ../axis57-fw/dist/v* release
node scripts/firmware-manifest.mjs DIR # a specific release directory
```

The source directory must contain `SHA256SUMS` and the required current-version
UF2 images (`axis57-dongle`, `axis57-left`, and `axis57-right`). The script
rejects non-release versions, missing images, mixed versions, empty files and
checksum mismatches. It copies only known UF2 images and writes `manifest.json`
with version, date, hardware id, size and SHA-256. Without a manifest the page
still accepts a local `.uf2` file.

Production firmware comes from this repository's public fixed Release,
[`firmware-latest`](https://github.com/Carvedge-Tech/axis57-web/releases/tag/firmware-latest).
The private firmware repository publishes only verified, versioned UF2 assets,
a reduced checksum file and metadata with version, date and public release summaries there. This public Release is
also the Firmware page's backup download location. The web repository never
receives a credential that can read the private firmware repository.

## Deploying

Before every web release, run `npm version patch --no-git-tag-version` or specify the intended version.
Commit both `package.json` and `package-lock.json` with the release changes.
Verify the new version on the About page. Firmware-only updates keep the web version unchanged.

Any static host works; the site uses relative asset paths and hash routes.
For a sub-path set `BASE_URL` at build time (`BASE_URL=/axis57-web/ npm run build`).

`.github/workflows/pages.yml` builds, tests and publishes to GitHub Pages on
every push to `master` and on `workflow_dispatch`. Before the final build it
downloads `firmware-latest` from this public repository and verifies its formal
version, metadata, required targets, sizes and SHA-256 values. A dispatched run
may provide `firmware_version`; a mismatch fails instead of deploying the wrong
release. Lint and unit tests run in parallel with the production build and
Chromium tests. Four browser workers share a single preview of the same
`dist` uploaded to Pages. Deployment requires both jobs to pass. A failed
download, verification, test or build leaves the previous deployment running.

Repository setup:

1. In **Settings → Pages**, select **GitHub Actions** as the source.
2. Keep workflow token permissions at their normal read-only default. The Pages
   workflow itself requests only `contents: read`, `pages: write`, and
   `id-token: write`.
3. Do not add the private firmware App key or any private-repository token here.
   The private `axis57-fw` workflow owns publication to `firmware-latest`.

Manual recovery: first rerun **Publish public firmware** in the private firmware
repository for its highest formal version. After the public assets are correct,
rerun **Pages** here with the same `firmware_version`. Repeated publication of
the same version is safe; versioned filenames avoid browser cache collisions.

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
