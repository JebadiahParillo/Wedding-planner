// Scope #16: Table shapes.
import { test, expect } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat, expectSeat, addTable } from './helpers.js';

test('switching a seated table to Long keeps the same guests in the same seats', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob');
  await addTable(page);
  await dragTo(page, panel(page).getByText('Ann'), seat(page, 0, 2));
  await dragTo(page, panel(page).getByText('Bob'), seat(page, 0, 5));
  const before = await seat(page, 0, 2).boundingBox();

  await tables(page).nth(0).locator('.table').click();
  const sheet = page.getByRole('form', { name: 'Edit table' });
  await expect(sheet.getByLabel('Round')).toBeChecked();
  await sheet.getByLabel('Long').check();
  await sheet.getByRole('button', { name: 'Done' }).click();

  await expect(tables(page).nth(0)).toHaveAttribute('data-shape', 'long');
  await expectSeat(page, 0, 2, 'Ann');
  await expectSeat(page, 0, 5, 'Bob');
  expect(await seat(page, 0, 2).boundingBox()).not.toEqual(before);

  // The shape is kept after a reload, and the seats still take a drop.
  await page.reload();
  await expect(tables(page).nth(0)).toHaveAttribute('data-shape', 'long');
  await dragTo(page, seat(page, 0, 2), seat(page, 0, 7));
  await expectSeat(page, 0, 7, 'Ann');
  await expectSeat(page, 0, 2, '');
});

test('a 20-seat head table fits on the floor plan', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Add table' }).click();
  const sheet = page.getByRole('form', { name: 'Edit table' });
  await sheet.getByLabel('Seats', { exact: true }).fill('20');
  await sheet.getByLabel('Head table').check();
  await sheet.getByRole('button', { name: 'Done' }).click();
  const floor = await page.locator('#floor').boundingBox();
  for (const i of [0, 19]) {
    const box = await seat(page, 0, i).boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(floor.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(floor.x + floor.width + 1);
  }
});

test('a plan saved by the previous version opens with round tables', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => localStorage.setItem('wp.plan', JSON.stringify({
    version: 1, updatedAt: null, lastExportedAt: null, categories: [],
    guests: [{ id: 'g1', name: 'Ann', rsvp: 'invited', categoryId: null }],
    tables: [{ id: 't1', name: 'Old', x: 0, y: 0,
      seats: Array.from({ length: 8 }, (_, i) => ({ guestId: i === 3 ? 'g1' : null, backupId: null })) }],
  })));
  await page.reload();
  await expect(tables(page).nth(0)).toHaveAttribute('data-shape', 'round');
  await expectSeat(page, 0, 3, 'Ann');
});
