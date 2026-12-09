// Scope #10: Guests, Categories and the People panel.
import { test, expect } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat, addTable } from './helpers.js';

const chips = (page) => panel(page).getByRole('listitem');

test('add a guest, edit them, and filter the People panel', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob', 'Her family');
  await pasteGuests(page, 'Cat', 'Work');

  await page.getByRole('button', { name: '+ Guest' }).click();
  const sheet = page.getByRole('form', { name: 'Guest' });
  await sheet.getByLabel('Name').fill('Dan');
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(chips(page)).toHaveText(['Ann', 'Bob', 'Cat', 'Dan']);
  await expect(panel(page)).toContainText('4 unseated of 4');

  // Tap a name: change category and RSVP.
  await chips(page).filter({ hasText: 'Dan' }).click();
  await expect(sheet.getByLabel('Name')).toHaveValue('Dan');
  await expect(sheet).toContainText('Unseated');
  await sheet.getByLabel('Category').selectOption({ label: 'Work' });
  await sheet.getByLabel('Yes').check();
  await sheet.getByRole('button', { name: 'Done' }).click();

  await panel(page).getByLabel('Show').selectOption({ label: 'No RSVP yet' });
  await expect(chips(page)).toHaveText(['Ann', 'Bob', 'Cat']);
  await panel(page).getByLabel('Show').selectOption({ label: 'All' });
  await panel(page).getByLabel('Category filter').selectOption({ label: 'Work' });
  await expect(chips(page)).toHaveText(['Cat', 'Dan']);
  await panel(page).getByLabel('Category filter').selectOption({ label: 'All categories' });

  // Seated guests say where they sit, and still show under "All".
  await addTable(page);
  await panel(page).getByLabel('Show').selectOption({ label: 'Unseated' });
  await dragTo(page, chips(page).filter({ hasText: 'Ann' }), tables(page).nth(0).locator('circle.table'));
  await seat(page, 0, 0).click();
  await expect(sheet.getByLabel('Name')).toHaveValue('Ann');
  await expect(sheet).toContainText('Table 1');

  // Delete a guest.
  await sheet.getByRole('button', { name: 'Delete guest' }).click();
  await expect(tables(page).nth(0)).toContainText('0/8 · 0/8');
  await expect(panel(page)).toContainText('3 unseated of 3');
});

test('manage categories; deleting one leaves its guests uncategorised', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann', 'Her family');
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Categories' }).click();
  const sheet = page.getByRole('form', { name: 'Categories' });
  await sheet.getByLabel('New category').fill('Friends');
  await sheet.getByRole('button', { name: 'Add' }).click();
  await expect(sheet.getByLabel('Category name')).toHaveCount(2);
  await sheet.getByLabel('Category name').first().fill('His family');
  await sheet.getByLabel('Category name').first().blur();
  await sheet.getByRole('button', { name: 'Delete His family' }).click();
  await expect(sheet.getByLabel('Category name')).toHaveCount(1);
  await sheet.getByRole('button', { name: 'Done' }).click();
  await chips(page).filter({ hasText: 'Ann' }).click();
  await expect(page.getByRole('form', { name: 'Guest' }).getByLabel('Category'))
    .toHaveValue('');
});

test('the People panel collapses to give the floor plan the screen', async ({ page }) => {
  await page.goto('./');
  const before = await page.locator('#floor').boundingBox();
  await page.getByRole('button', { name: 'Hide people' }).click();
  await expect(panel(page)).toBeHidden();
  const after = await page.locator('#floor').boundingBox();
  expect(after.width).toBeGreaterThan(before.width + 100);
  await page.getByRole('button', { name: 'Show people' }).click();
  await expect(panel(page)).toBeVisible();
});
