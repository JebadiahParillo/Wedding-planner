// End-to-end tests drive the app as an iPhone: WebKit, touch on, 390x664.
// E2E_BROWSER=chromium runs the same tests in Chromium where WebKit can't be
// installed (cloud sessions); CI always runs WebKit.
import { defineConfig, devices } from '@playwright/test';

const browserName = process.env.E2E_BROWSER || 'webkit';

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'line',
  use: {
    ...devices['iPhone 13'],
    browserName,
    viewport: { width: 390, height: 664 },
    baseURL: 'http://localhost:4173/',
    trace: 'off',
  },
  webServer: {
    command: 'python3 -m http.server 4173 -d app',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
