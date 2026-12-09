// Scope #8: seat, move and unseat Guests by drag; move Tables.
import { test, expect } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat, expectSeat, addTable } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob\nCat');
  await addTable(page);
  await addTable(page);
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

test('two seated guests swap when one is dropped on the other', async ({ page }) => {
  await dragTo(page, panel(page).getByText('Ann'), seat(page, 0, 0));
  await dragTo(page, panel(page).getByText('Bob'), seat(page, 1, 2));
  await dragTo(page, seat(page, 0, 0), seat(page, 1, 2));
  await expectSeat(page, 1, 2, 'Ann');
  await expectSeat(page, 0, 0, 'Bob');
});

test('a seated guest dragged from the "All" list off the tables is unseated', async ({ page }) => {
  await dragTo(page, panel(page).getByText('Ann'), seat(page, 0, 0));
  await panel(page).getByLabel('Show').selectOption({ label: 'All' });
  await dragTo(page, panel(page).getByRole('listitem').filter({ hasText: 'Ann' }),
    await page.locator('#floor').boundingBox(), { x: 0, y: 250 });
  await expectSeat(page, 0, 0, '');
});

test('a drop on a full table says so and changes nothing', async ({ page }) => {
  await tables(page).nth(0).locator('circle.table').click();
  await page.getByLabel('Seats', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Done' }).click();
  await dragTo(page, panel(page).getByText('Ann'), tables(page).nth(0).locator('circle.table'));
  await dragTo(page, panel(page).getByText('Bob'), tables(page).nth(0).locator('circle.table'));
  await expect(page.getByRole('alert')).toContainText('Table 1 is full');
  await expect(panel(page).getByRole('listitem')).toHaveText(['Bob', 'Cat']);
});
