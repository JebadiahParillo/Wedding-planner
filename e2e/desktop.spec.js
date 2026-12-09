// Mac and PC browsers: everything also works with a keyboard, and the Guest
// sheet can seat a Guest without dragging.
import { test, expect } from '@playwright/test';
import { pasteGuests, panel, tables, addTable, expectSeat } from './helpers.js';

test('seat a guest from the Guest sheet, without dragging', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann');
  await addTable(page);
  await panel(page).getByRole('listitem').filter({ hasText: 'Ann' }).click();
  const sheet = page.getByRole('form', { name: 'Guest' });
  await sheet.getByLabel('Table').selectOption({ label: 'Table 1' });
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expectSeat(page, 0, 0, 'Ann');
  await panel(page).getByLabel('Show').selectOption({ label: 'All' });
  await panel(page).getByRole('listitem').filter({ hasText: 'Ann' }).click();
  await sheet.getByLabel('Table').selectOption({ label: 'Unseated' });
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expectSeat(page, 0, 0, '');
});

test('keyboard: open a table and a guest with Enter, close with Escape', async ({ page, isMobile }) => {
  test.skip(isMobile, 'phones have no keyboard');
  await page.goto('./');
  await pasteGuests(page, 'Ann');
  await addTable(page);

  await tables(page).nth(0).focus();
  await page.keyboard.press('Enter');
  const tableSheet = page.getByRole('form', { name: 'Edit table' });
  await expect(tableSheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(tableSheet).toBeHidden();

  await panel(page).getByRole('listitem').filter({ hasText: 'Ann' }).focus();
  await page.keyboard.press('Enter');
  const guestSheet = page.getByRole('form', { name: 'Guest' });
  await expect(guestSheet.getByLabel('Name')).toHaveValue('Ann');
  await page.keyboard.press('Escape');
  await expect(guestSheet).toBeHidden();
});
