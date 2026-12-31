import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://localhost:4173' + (process.env.BASE_URL ?? '/')
const preview = 'npm run preview -- --port 4173 --strictPort'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  // Chromium only: WebHID is Chromium-only, the app shows a notice elsewhere.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: process.env.AXIS57_USE_DIST === '1' ? preview : `npm run build && ${preview}`,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
