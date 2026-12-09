// Scope #21: two phones share one Plan through the sync server. Each phone
// is its own browser context, so each has its own storage, like two devices.
import { test, expect } from '@playwright/test';
import { tables, addTable, pasteGuests, panel } from './helpers.js';

const menu = (page) => page.getByRole('button', { name: 'Menu' }).click();

async function phone(browser, use) {
  const context = await browser.newContext({ ...use, baseURL: 'http://localhost:4173/' });
  const page = await context.newPage();
  await page.goto('./');
  return { context, page };
}

test('a change on one phone shows up on the other', async ({ browser }, testInfo) => {
  const a = await phone(browser, testInfo.project.use);
  const b = await phone(browser, testInfo.project.use);

  await pasteGuests(a.page, 'Ada\nBo', 'Friends');
  await addTable(a.page);
  await menu(a.page);
  await a.page.getByRole('button', { name: 'Turn on sync' }).click();
  const link = await a.page.getByRole('textbox', { name: 'Sync link', exact: true }).inputValue();
  expect(link).toMatch(/#sync=[0-9a-f]{32}\.[A-Za-z0-9_-]{43}$/);
  await a.page.getByRole('button', { name: 'Done' }).click();
  await menu(a.page);
  await expect(a.page.locator('#sync-status')).toContainText('Synced');

  // B already has a table of its own; joining replaces it and keeps it.
  await addTable(b.page);
  await addTable(b.page);
  await menu(b.page);
  await b.page.getByRole('button', { name: 'Join sync' }).click();
  await b.page.getByLabel('Paste the sync link').fill(link);
  await b.page.getByRole('button', { name: 'Join' }).click();
  await expect(tables(b.page)).toHaveCount(1);
  await expect(panel(b.page)).toContainText('Ada');
  await menu(b.page);
  await expect(b.page.getByRole('button', { name: 'Restore previous plan' })).toBeVisible();
  await menu(b.page);

  // A adds a table; B gets it on its next open.
  await addTable(a.page);
  await menu(a.page);
  await expect(a.page.locator('#sync-status')).toContainText('Synced');
  await b.page.reload();
  await expect(tables(b.page)).toHaveCount(2);

  // And back the other way.
  await addTable(b.page);
  await menu(b.page);
  await expect(b.page.locator('#sync-status')).toContainText('Synced');
  await a.page.reload();
  await expect(tables(a.page)).toHaveCount(3);

  await a.context.close();
  await b.context.close();
});

// Scope #22: edits made on both phones while offline are merged, not lost.
test('both phones edit offline, reconnect, and both keep both edits', async ({ browser }, testInfo) => {
  const a = await phone(browser, testInfo.project.use);
  const b = await phone(browser, testInfo.project.use);
  await pasteGuests(a.page, 'Ada', 'Friends');
  await menu(a.page);
  await a.page.getByRole('button', { name: 'Turn on sync' }).click();
  const link = await a.page.getByRole('textbox', { name: 'Sync link', exact: true }).inputValue();
  await a.page.getByRole('button', { name: 'Done' }).click();
  await menu(b.page);
  await b.page.getByRole('button', { name: 'Join sync' }).click();
  await b.page.getByLabel('Paste the sync link').fill(link);
  await b.page.getByRole('button', { name: 'Join' }).click();
  await expect(panel(b.page)).toContainText('Ada');

  await a.context.setOffline(true);
  await b.context.setOffline(true);
  await pasteGuests(a.page, 'Bo', 'Friends');
  await pasteGuests(b.page, 'Cy', 'Family');
  await menu(b.page);
  await expect(b.page.locator('#sync-status')).toHaveText('Offline, 1 change waiting');
  await menu(b.page);

  await a.context.setOffline(false);
  await menu(a.page);
  await expect(a.page.locator('#sync-status')).toContainText('Synced');
  await menu(a.page);
  await b.context.setOffline(false);
  await menu(b.page);
  await expect(b.page.locator('#sync-status')).toContainText('Synced');
  await menu(b.page);
  for (const name of ['Ada', 'Bo', 'Cy']) await expect(panel(b.page)).toContainText(name);

  await a.page.reload();
  for (const name of ['Ada', 'Bo', 'Cy']) await expect(panel(a.page)).toContainText(name);

  await a.context.close();
  await b.context.close();
});

// Scope #23: a new Sync link stops the old one; Stop sync leaves this phone alone.
async function turnOnSync(page) {
  await menu(page);
  await page.getByRole('button', { name: 'Turn on sync' }).click();
  const link = await page.getByRole('textbox', { name: 'Sync link', exact: true }).inputValue();
  await page.getByRole('button', { name: 'Done' }).click();
  return link;
}
async function joinSync(page, link) {
  await menu(page);
  await page.getByRole('button', { name: 'Join sync' }).click();
  await page.getByLabel('Paste the sync link').fill(link);
  await page.getByRole('button', { name: 'Join' }).click();
}

test('a new sync link stops the old one working', async ({ browser }, testInfo) => {
  const a = await phone(browser, testInfo.project.use);
  const b = await phone(browser, testInfo.project.use);
  await pasteGuests(a.page, 'Ada', 'Friends');
  const oldLink = await turnOnSync(a.page);
  await joinSync(b.page, oldLink);
  await expect(panel(b.page)).toContainText('Ada');

  await menu(a.page);
  await a.page.getByRole('button', { name: 'New sync link' }).click();
  const newLink = await a.page.getByRole('textbox', { name: 'Sync link', exact: true }).inputValue();
  expect(newLink).not.toBe(oldLink);
  await a.page.getByRole('button', { name: 'Done' }).click();
  await menu(a.page);
  await expect(a.page.locator('#sync-status')).toContainText('Synced');
  await menu(a.page);

  await b.page.reload();
  await menu(b.page);
  await expect(b.page.locator('#sync-status')).toContainText('replaced');
  await menu(b.page);
  await pasteGuests(a.page, 'Bo', 'Friends');
  await menu(a.page);
  await expect(a.page.locator('#sync-status')).toContainText('Synced');
  await menu(a.page);
  await menu(b.page);
  await b.page.getByRole('button', { name: 'Stop sync on this phone' }).click();
  await joinSync(b.page, newLink);
  await expect(panel(b.page)).toContainText('Bo');

  await a.context.close();
  await b.context.close();
});

test('stop sync on this phone keeps the plan and stops syncing', async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ada', 'Friends');
  await turnOnSync(page);
  await menu(page);
  await page.getByRole('button', { name: 'Stop sync on this phone' }).click();
  await expect(panel(page)).toContainText('Ada');
  await menu(page);
  await expect(page.getByRole('button', { name: 'Turn on sync' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop sync on this phone' })).toBeHidden();
  await expect(page.locator('#sync-status')).toBeHidden();
  await page.reload();
  await menu(page);
  await expect(page.getByRole('button', { name: 'Turn on sync' })).toBeVisible();
});

// Scope #25: while both phones are open, a change shows up on the other
// straight away, with no reload or return to the app.
test('a change on one open phone appears on the other without a reload', async ({ browser }, testInfo) => {
  const a = await phone(browser, testInfo.project.use);
  const b = await phone(browser, testInfo.project.use);
  const link = await turnOnSync(a.page);
  await joinSync(b.page, link);
  await expect(tables(b.page)).toHaveCount(0);

  await addTable(a.page);
  await expect(tables(b.page)).toHaveCount(1);
  await pasteGuests(b.page, 'Ada', 'Friends');
  await expect(panel(a.page)).toContainText('Ada');

  await a.context.close();
  await b.context.close();
});

test('a link that isn\'t a sync link is refused', async ({ page }) => {
  await page.goto('./');
  await menu(page);
  await page.getByRole('button', { name: 'Join sync' }).click();
  await page.getByLabel('Paste the sync link').fill('https://example.com/');
  await page.getByRole('button', { name: 'Join' }).click();
  await expect(page.getByRole('alert')).toContainText("isn't a sync link");
});
