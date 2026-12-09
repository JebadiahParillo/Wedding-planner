// The walking skeleton: one trip through every part of the app, as in
// docs/architecture.md "Seams and the done check".
import { test, expect } from '@playwright/test';

// The share sheet is the one thing stubbed: catch the file instead.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => {
      window.__shared = { name: files[0].name, text: await files[0].text() };
    };
  });
});

async function dragTo(page, from, to) {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await page.mouse.up();
}

test('paste, seat, persist, share and open a plan', async ({ page, context }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { name: 'Seating plan' })).toBeVisible();

  // Paste three guests into a new category.
  await page.getByRole('button', { name: 'Paste list' }).click();
  await page.getByLabel('Names, one per line').fill('Ann\nBob\nCat');
  await page.getByLabel('Category').fill('Her family');
  await page.getByRole('button', { name: 'Add guests' }).click();
  const panel = page.getByRole('region', { name: 'Unseated guests' });
  await expect(panel.getByRole('listitem')).toHaveText(['Ann', 'Bob', 'Cat']);

  // Add a table and drag a guest onto it.
  await page.getByRole('button', { name: 'Add table' }).click();
  const table = page.locator('[data-table-id]').first();
  await expect(table).toContainText('0/8 · 0/8');
  await dragTo(page, panel.getByText('Ann'), table);
  await expect(table).toContainText('0/8 · 1/8');
  await expect(panel.getByRole('listitem')).toHaveText(['Bob', 'Cat']);

  // Autosaved: a reload keeps her seated.
  await page.reload();
  await expect(page.locator('[data-table-id]').first()).toContainText('0/8 · 1/8');

  // Share the plan file.
  await page.getByRole('button', { name: 'Share plan' }).click();
  await page.waitForFunction(() => window.__shared);
  const shared = await page.evaluate(() => window.__shared);
  expect(shared.name).toMatch(/^seating-plan-\d{4}-\d{2}-\d{2}\.json$/);

  // Lose everything, then open the file: same plan back.
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('[data-table-id]')).toHaveCount(0);
  await page.getByLabel('Open plan').setInputFiles({
    name: shared.name, mimeType: 'application/json', buffer: Buffer.from(shared.text),
  });
  await page.getByRole('button', { name: 'Replace my plan' }).click();
  await expect(page.locator('[data-table-id]').first()).toContainText('0/8 · 1/8');
  await expect(panel.getByRole('listitem')).toHaveText(['Bob', 'Cat']);

});

async function seatOneGuest(page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Paste list' }).click();
  await page.getByLabel('Names, one per line').fill('Ann');
  await page.getByRole('button', { name: 'Add guests' }).click();
  await page.getByRole('button', { name: 'Add table' }).click();
  await dragTo(page, page.getByRole('region', { name: 'Unseated guests' }).getByText('Ann'),
    page.locator('[data-table-id]').first());
  await expect(page.locator('[data-table-id]').first()).toContainText('0/8 · 1/8');
}

test('the service worker controls the app and caches every app file', async ({ page }) => {
  await seatOneGuest(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const cached = await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys())[0]);
    return (await cache.keys()).map((r) => new URL(r.url).pathname);
  });
  for (const path of ['/', '/index.html', '/style.css', '/main.js', '/plan.js',
    '/manifest.webmanifest', '/icons/apple-touch-icon.png']) {
    expect(cached).toContain(path);
  }
});

// Playwright's WebKit can't reload offline through a service worker ("WebKit
// encountered an internal error"), so this runs in the Chromium project.
test('opens offline once the service worker has the app @chromium', async ({ page, context }) => {
  await seatOneGuest(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('[data-table-id]').first()).toContainText('0/8 · 1/8');
});

test('a file that is not a plan file is refused and changes nothing', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Add table' }).click();
  await page.getByLabel('Open plan').setInputFiles({
    name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}'),
  });
  await expect(page.getByRole('alert')).toContainText('not a plan file');
  await expect(page.locator('[data-table-id]')).toHaveCount(1);
});
