// Shared steps for the end-to-end tests.
import { expect } from '@playwright/test';

// A drag with Pointer Events, the way a finger does it: press, move, lift.
export async function dragTo(page, from, to, offset = { x: 0, y: 0 }) {
  const a = await from.boundingBox();
  const b = typeof to.boundingBox === 'function' ? await to.boundingBox() : to;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 3 });
  await page.mouse.move(b.x + (b.width || 0) / 2 + offset.x, b.y + (b.height || 0) / 2 + offset.y,
    { steps: 10 });
  await page.mouse.up();
}

export async function pasteGuests(page, names, category = '') {
  await page.getByRole('button', { name: 'Paste list' }).click();
  await page.getByLabel('Names, one per line').fill(names);
  await page.getByLabel('Category', { exact: true }).fill(category);
  await page.getByRole('button', { name: 'Add guests' }).click();
}

export const panel = (page) => page.getByRole('region', { name: 'People' });
export const tables = (page) => page.locator('#floor [data-table-id]');
export const seat = (page, table, index) =>
  tables(page).nth(table).locator(`[data-seat-index="${index}"]`);

export async function expectSeat(page, table, index, name) {
  await expect(seat(page, table, index)).toHaveAttribute('aria-label',
    `Seat ${index + 1}: ${name || 'empty'}`);
}

// "Add table" opens its Edit table sheet; Done keeps the defaults.
export async function addTable(page) {
  await page.getByRole('button', { name: 'Add table' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
}
