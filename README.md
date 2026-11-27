# axis57 web configurator

Browser configurator for the axis57 split keyboard (firmware: `axis57-fw`). It
talks to the dongle over WebHID: status, settings, keymap, key tester, microphone
test and firmware updates. No install, no server: the page is static files and all
logic runs in the browser.

Browsers: desktop Chrome, Edge and other Chromium-based browsers (Windows, macOS,
Linux). Safari, Firefox and mobile browsers have no WebHID; the page says so.

## Development

```bash
nvm use            # Node 22 (.nvmrc)
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest unit / component tests
npm run test:e2e   # Playwright (builds and serves the site)
npm run build      # static site in dist/
```

Stack: React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui (Base UI),
Framer Motion, i18next, react-router (hash routing, works on GitHub Pages).

## Linux

The browser needs access to the dongle's hidraw node:

```
# /etc/udev/rules.d/70-axis57.rules
KERNEL=="hidraw*", ATTRS{idVendor}=="2fe3", ATTRS{idProduct}=="570[01]", MODE="0660", TAG+="uaccess"
```

Then `sudo udevadm control --reload && sudo udevadm trigger` and re-plug the dongle.
