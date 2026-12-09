// End-to-end tests drive the app on every platform the Couple might use:
// iPhone (WebKit, touch, 390x664), Android (Pixel 7, Chromium, touch), and
// desktop Chrome, Firefox and Safari (WebKit) on a Mac or PC with mouse and
// keyboard. CI runs every project.
//
// E2E_BROWSER=chromium (cloud sessions, where only Chromium is installed)
// runs the iPhone project in Chromium and skips the projects whose engine
// isn't installed. Tests tagged @chromium run in Chromium everywhere.
import { defineConfig, devices } from '@playwright/test';

const only = process.env.E2E_BROWSER;
const iphone = { ...devices['iPhone 13'], viewport: { width: 390, height: 664 } };

const projects = [
  { name: 'iphone', grepInvert: /@chromium/, use: { ...iphone, browserName: only || 'webkit' } },
  // Tests WebKit-in-Playwright can't run (offline reload through the
  // service worker). Same iPhone size and touch, Chromium engine.
  { name: 'iphone-chromium', grep: /@chromium/, use: { ...iphone, browserName: 'chromium' } },
  { name: 'android', grepInvert: /@chromium/, use: { ...devices['Pixel 7'], browserName: 'chromium' } },
  { name: 'desktop-chrome', grepInvert: /@chromium/, use: { ...devices['Desktop Chrome'], browserName: 'chromium' } },
  { name: 'desktop-firefox', grepInvert: /@chromium/, use: { ...devices['Desktop Firefox'], browserName: 'firefox' } },
  { name: 'desktop-safari', grepInvert: /@chromium/, use: { ...devices['Desktop Safari'], browserName: 'webkit' } },
].filter((p) => !only || p.name.startsWith('iphone') || p.use.browserName === only);

export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'line',
  use: {
    baseURL: 'http://localhost:4173/',
    trace: 'off',
  },
  projects,
  webServer: {
    command: 'python3 -m http.server 4173 -d app',
    url: 'http://localhost:4173/',
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
