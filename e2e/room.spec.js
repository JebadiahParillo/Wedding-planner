// Scope #18: Room features on the Floor plan.
import { test, expect } from '@playwright/test';
import { dragTo, addTable, tables } from './helpers.js';

const features = (page) => page.locator('#floor [data-feature-id]');

test('add a dance floor, drag it, reload and find it where it was left', async ({ page }) => {
  await page.goto('./');
  await addTable(page);
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Add room feature' }).click();
  const sheet = page.getByRole('form', { name: 'Room feature' });
  await expect(sheet.getByLabel('Name')).toHaveValue('Dance floor');
  await sheet.getByLabel('Width').fill('8');
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(features(page)).toHaveCount(1);
  await expect(features(page).nth(0)).toContainText('Dance floor');

  // Drawn behind the tables.
  const order = await page.locator('#floor > g').evaluateAll((gs) => gs.map((g) => (g.dataset.featureId ? 'feature' : 'table')));
  expect(order).toEqual(['feature', 'table']);

  const before = await features(page).nth(0).boundingBox();
  await dragTo(page, features(page).nth(0), { x: before.x + 60, y: before.y + 40, width: before.width, height: before.height });
  const moved = await features(page).nth(0).getAttribute('transform');
  await page.reload();
  await expect(features(page).nth(0)).toHaveAttribute('transform', moved);
  await expect(features(page).nth(0)).toContainText('Dance floor');

  // Tap it to rename or delete it; the table stays.
  await features(page).nth(0).locator('rect').click();
  await sheet.getByLabel('Name').fill('Stage');
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(features(page).nth(0)).toContainText('Stage');
  await features(page).nth(0).locator('rect').click();
  await sheet.getByRole('button', { name: 'Delete' }).click();
  await expect(features(page)).toHaveCount(0);
  await expect(tables(page)).toHaveCount(1);
});
