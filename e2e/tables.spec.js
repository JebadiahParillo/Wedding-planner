// Scope #9: set up Tables.
import { test, expect } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat } from './helpers.js';

test('add a table, name it and change its seats; tap it to edit; delete it', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob');
  await page.getByRole('button', { name: 'Add table' }).click();
  const sheet = page.getByRole('form', { name: 'Edit table' });
  await expect(sheet.getByLabel('Name')).toHaveValue('Table 1');
  await expect(sheet.getByLabel('Seats', { exact: true })).toHaveValue('8');
  await sheet.getByLabel('Name').fill('Top table');
  await sheet.getByLabel('Seats', { exact: true }).fill('10');
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toBeHidden();
  await expect(tables(page).nth(0)).toContainText('Top table');
  await expect(tables(page).nth(0)).toContainText('0/10 · 0/10');

  await dragTo(page, panel(page).getByText('Ann'), seat(page, 0, 9));
  await tables(page).nth(0).locator('circle.table').click();
  await expect(sheet.getByRole('listitem')).toContainText(['Seat 10: Ann']);

  // Removing Ann's seat is refused with a message.
  await sheet.getByLabel('Seats', { exact: true }).fill('8');
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('alert')).toContainText('Move Ann to another seat first');
  await expect(tables(page).nth(0)).toContainText('0/10 · 1/10');

  await tables(page).nth(0).locator('circle.table').click();
  await sheet.getByRole('button', { name: 'Delete table' }).click();
  await expect(tables(page)).toHaveCount(0);
  await expect(panel(page).getByRole('listitem')).toHaveText(['Ann', 'Bob']);
});

test('20 tables all fit on the floor plan', async ({ page }) => {
  await page.goto('./');
  for (let i = 0; i < 20; i++) {
    await page.getByRole('button', { name: 'Add table' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
  }
  await expect(tables(page)).toHaveCount(20);
  const floor = await page.locator('#floor').boundingBox();
  for (let i = 0; i < 20; i++) {
    const box = await tables(page).nth(i).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(floor.x - 1);
    expect(box.y).toBeGreaterThanOrEqual(floor.y - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(floor.x + floor.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(floor.y + floor.height + 1);
  }
});

test('20 tables all fit on the floor plan held sideways', async ({ page }) => {
  await page.setViewportSize({ width: 664, height: 390 });
  await page.goto('./');
  for (let i = 0; i < 20; i++) {
    await page.getByRole('button', { name: 'Add table' }).click();
    await page.getByRole('button', { name: 'Done' }).click();
  }
  const floor = await page.locator('#floor').boundingBox();
  for (let i = 0; i < 20; i++) {
    const box = await tables(page).nth(i).boundingBox();
    expect(box.y + box.height).toBeLessThanOrEqual(floor.y + floor.height + 1);
    expect(box.x + box.width).toBeLessThanOrEqual(floor.x + floor.width + 1);
  }
});
