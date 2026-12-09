// Scope #11: RSVPs and Backup guests on the Floor plan.
import { test, expect } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat, addTable } from './helpers.js';

test('a declined guest shows their backup guest, counts follow, the table is flagged', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob\nCat');
  await addTable(page);
  const chip = (name) => panel(page).getByRole('listitem').filter({ hasText: name });
  await dragTo(page, chip('Ann'), seat(page, 0, 0));
  await dragTo(page, chip('Cat'), seat(page, 0, 1));

  // Bob is Ann's backup guest.
  await tables(page).nth(0).locator('circle.table').click();
  const sheet = page.getByRole('form', { name: 'Edit table' });
  await sheet.getByLabel('Backup for seat 1').selectOption({ label: 'Bob' });
  await sheet.getByRole('button', { name: 'Done' }).click();

  // Cat says yes, Ann says no.
  for (const [name, answer, at] of [['Cat', 'Yes', 1], ['Ann', 'No', 0]]) {
    await seat(page, 0, at).click();
    const guest = page.getByRole('form', { name: 'Guest' });
    await guest.getByLabel(answer).check();
    await guest.getByRole('button', { name: 'Done' }).click();
  }
  await expect(seat(page, 0, 0)).toHaveAttribute('aria-label', 'Seat 1: Bob (backup for Ann)');
  await expect(tables(page).nth(0)).toContainText('1/8 · 2/8');
  await expect(tables(page).nth(0)).toHaveAttribute('data-flagged', 'true');

  // Bob says yes too: both confirmed.
  await panel(page).getByLabel('Show').selectOption({ label: 'All' });
  await chip('Bob').click();
  await page.getByRole('form', { name: 'Guest' }).getByLabel('Yes').check();
  await page.getByRole('form', { name: 'Guest' }).getByRole('button', { name: 'Done' }).click();
  await expect(tables(page).nth(0)).toContainText('2/8 · 2/8');

  // Clearing the backup shows Ann, who said no.
  await tables(page).nth(0).locator('circle.table').click();
  await sheet.getByLabel('Backup for seat 1').selectOption({ label: 'No backup' });
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(seat(page, 0, 0)).toHaveAttribute('aria-label', 'Seat 1: Ann (said no)');
  await expect(tables(page).nth(0)).toContainText('1/8 · 2/8');
});

test('a backup guest picked for one seat is not offered for another', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob\nCat');
  await addTable(page);
  const chip = (name) => panel(page).getByRole('listitem').filter({ hasText: name });
  await dragTo(page, chip('Ann'), seat(page, 0, 0));
  await dragTo(page, chip('Cat'), seat(page, 0, 1));
  await tables(page).nth(0).locator('circle.table').click();
  const sheet = page.getByRole('form', { name: 'Edit table' });
  await sheet.getByLabel('Backup for seat 1').selectOption({ label: 'Bob' });
  await expect(sheet.getByLabel('Backup for seat 2').getByRole('option')).toHaveText(['No backup']);
});
