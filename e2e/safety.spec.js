// Scope #12: the menu keeps the Plan safe.
import { test, expect } from '@playwright/test';
import { tables, addTable } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async ({ files }) => {
      window.__shared = { name: files[0].name, text: await files[0].text() };
    };
  });
});

const menu = (page) => page.getByRole('button', { name: 'Menu' }).click();

test('the menu shows when the plan was last shared', async ({ page }) => {
  await page.goto('./');
  await menu(page);
  await expect(page.locator('#menu')).toContainText('Never shared');
  await page.getByRole('button', { name: 'Share plan' }).click();
  await page.waitForFunction(() => window.__shared);
  await menu(page);
  await expect(page.locator('#menu')).toContainText('Last shared today');
});

test('restore the previous plan after opening a plan file', async ({ page }) => {
  await page.goto('./');
  await addTable(page);
  await menu(page);
  await page.getByRole('button', { name: 'Share plan' }).click();
  await page.waitForFunction(() => window.__shared);
  const shared = await page.evaluate(() => window.__shared);

  await addTable(page);
  await expect(tables(page)).toHaveCount(2);
  await menu(page);
  await expect(page.getByRole('button', { name: 'Restore previous plan' })).toBeHidden();
  await page.getByLabel('Open plan').setInputFiles({
    name: shared.name, mimeType: 'application/json', buffer: Buffer.from(shared.text),
  });
  await page.getByRole('button', { name: 'Replace my plan' }).click();
  await expect(tables(page)).toHaveCount(1);

  await menu(page);
  await page.getByRole('button', { name: 'Restore previous plan' }).click();
  await expect(tables(page)).toHaveCount(2);
  await page.reload();
  await expect(tables(page)).toHaveCount(2);
});
