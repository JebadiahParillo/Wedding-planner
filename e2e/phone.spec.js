// Real touch input (not a mouse) and getting new versions onto phones.
// CDP touch events exist only in Chromium, so these run in the Chromium
// project at iPhone size.
import { test, expect } from '@playwright/test';
import { pasteGuests, panel, tables, addTable } from './helpers.js';

async function touchDrag(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const point = (x, y) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from.x, from.y) });
  for (let i = 1; i <= 12; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove',
      touchPoints: point(from.x + ((to.x - from.x) * i) / 12, from.y + ((to.y - from.y) * i) / 12) });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const centre = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

test('a finger drags a name onto a table @chromium', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob');
  await addTable(page);
  const chip = centre(await panel(page).getByRole('listitem').first().boundingBox());
  const table = centre(await tables(page).nth(0).locator('circle.table').boundingBox());
  await touchDrag(page, chip, table);
  await expect(tables(page).nth(0)).toContainText('0/8 · 1/8');
});

test('a finger moving up or down the People panel scrolls it, not a drag @chromium', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, Array.from({ length: 40 }, (_, i) => `Guest ${i}`).join('\n'));
  await addTable(page);
  const list = page.locator('#people');
  const chip = centre(await panel(page).getByRole('listitem').nth(3).boundingBox());
  await touchDrag(page, chip, { x: chip.x, y: chip.y - 200 });
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(50);
  await expect(tables(page).nth(0)).toContainText('0/8 · 0/8');
});

test('an online phone gets the newest app, not an old cached copy @chromium', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  // Pretend the cache holds an old version of the page.
  await page.evaluate(async () => {
    const cache = await caches.open((await caches.keys())[0]);
    await cache.put('./', new Response('<title>old</title>', { headers: { 'Content-Type': 'text/html' } }));
    await cache.put('index.html', new Response('<title>old</title>', { headers: { 'Content-Type': 'text/html' } }));
  });
  await page.reload();
  await expect(page).toHaveTitle('Seating plan');
});

test('Add table puts the cursor in the name, ready to type', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Add table' }).click();
  await expect(page.getByRole('form', { name: 'Edit table' }).getByLabel('Name')).toBeFocused();
});
