// Scope #24: the app moved from GitHub Pages to the Cloudflare Worker. The
// copy still on Pages says where it went and how to bring the plan along,
// and hides sync, which can't work there.
import { test, expect } from '@playwright/test';

const PAGES = 'https://jebadiahparillo.github.io/Wedding-planner/';

test('the old Pages address points to the new one and hides sync', async ({ browser }, testInfo) => {
  const context = await browser.newContext({ ...testInfo.project.use, serviceWorkers: 'block' });
  // Serve the app files as if from Pages.
  await context.route(`${PAGES}**`, async (route) => {
    const path = route.request().url().slice(PAGES.length);
    route.fulfill({ response: await context.request.get(`http://localhost:4173/${path}`) });
  });
  const page = await context.newPage();
  await page.goto(PAGES);
  const banner = page.getByRole('region', { name: 'The app has moved' });
  await expect(banner).toContainText('Share plan here, then Open plan there');
  await expect(banner.getByRole('link')).toHaveAttribute('href', /^https:\/\/wedding-planner\.[a-z0-9-]+\.workers\.dev\/$/);
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.getByRole('button', { name: 'Turn on sync' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Join sync' })).toBeHidden();
  await context.close();
});

test('the new address shows no banner', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Add table' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'The app has moved' })).toHaveCount(0);
});
