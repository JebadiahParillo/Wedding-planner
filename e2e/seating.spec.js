// Scope #8: seat, move and unseat Guests by drag; move Tables.
import { test, expect } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat, expectSeat } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob\nCat');
  await page.getByRole('button', { name: 'Add table' }).click();
  await page.getByRole('button', { name: 'Add table' }).click();
});

test('drag a name onto a chosen seat, to another table, and off again', async ({ page }) => {
  await dragTo(page, panel(page).getByText('Ann'), seat(page, 0, 3));
  await expectSeat(page, 0, 3, 'Ann');
  await expect(tables(page).nth(0)).toContainText('0/8 · 1/8');

  // A seated guest dragged onto another table takes its first empty seat.
  await dragTo(page, seat(page, 0, 3), tables(page).nth(1).locator('circle.table'));
  await expectSeat(page, 0, 3, '');
  await expectSeat(page, 1, 0, 'Ann');

  // Dropped on an occupied seat, a guest from the panel takes it.
  await dragTo(page, panel(page).getByText('Bob'), seat(page, 1, 0));
  await expectSeat(page, 1, 0, 'Bob');
  await expect(panel(page).getByRole('listitem')).toHaveText(['Ann', 'Cat']);

  // Dragged off every table, a guest goes back to unseated.
  await dragTo(page, seat(page, 1, 0), panel(page));
  await expectSeat(page, 1, 0, '');
  await expect(panel(page).getByRole('listitem')).toHaveText(['Ann', 'Bob', 'Cat']);
});

test('drag a table to a new place on the floor plan; it stays there', async ({ page }) => {
  const table = tables(page).nth(0);
  const before = await table.locator('circle.table').boundingBox();
  await dragTo(page, table.locator('circle.table'), before, { x: 0, y: 120 });
  const after = await table.locator('circle.table').boundingBox();
  expect(after.y - before.y).toBeGreaterThan(80);
  await page.reload();
  const reloaded = await tables(page).nth(0).locator('circle.table').boundingBox();
  expect(Math.abs(reloaded.y - after.y)).toBeLessThan(2);
});
