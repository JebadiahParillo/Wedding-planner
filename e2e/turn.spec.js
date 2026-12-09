// Scope #17: turning a Table in 45° steps.
import { test, expect } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat, expectSeat, addTable } from './helpers.js';

test('a guest dropped on a chosen seat of a Long table turned 90° lands in that seat', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob');
  await addTable(page);
  await tables(page).nth(0).locator('.table').click();
  const sheet = page.getByRole('form', { name: 'Edit table' });
  await sheet.getByLabel('Long').check();
  await sheet.getByRole('button', { name: /^Turn/ }).click();
  await expect(sheet.getByRole('button', { name: /^Turn/ })).toContainText('45°');
  await sheet.getByRole('button', { name: /^Turn/ }).click();
  await expect(sheet.getByRole('button', { name: /^Turn/ })).toContainText('90°');
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(tables(page).nth(0)).toHaveAttribute('data-shape', 'long');
  await expect(tables(page).nth(0)).toHaveAttribute('data-turn', '90');

  // Turned 90°, the long sides run up and down: seats 1 and 2 face each other across it.
  const a = await seat(page, 0, 0).boundingBox();
  const b = await seat(page, 0, 1).boundingBox();
  expect(Math.abs(a.y - b.y)).toBeLessThan(2);
  expect(Math.abs(a.x - b.x)).toBeGreaterThan(10);

  await dragTo(page, panel(page).getByText('Ann'), seat(page, 0, 5));
  await expectSeat(page, 0, 5, 'Ann');
  await dragTo(page, panel(page).getByText('Bob'), seat(page, 0, 6));
  await expectSeat(page, 0, 6, 'Bob');

  // The name stays upright, and the turn is kept after a reload.
  await expect(tables(page).nth(0).locator('text').first()).not.toHaveAttribute('transform', /rotate/);
  await page.reload();
  await expect(tables(page).nth(0)).toHaveAttribute('data-turn', '90');
  await expectSeat(page, 0, 5, 'Ann');
});
