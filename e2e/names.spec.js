// #27: guest names on the Floor plan, zoom, and a Guest's Category on hover
// (mouse) or press and hold (finger).
import { test, expect } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat, addTable } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob', 'Her family');
  await addTable(page);
  await dragTo(page, panel(page).getByText('Ann'), seat(page, 0, 0));
});

test('each table shows the names of its guests', async ({ page }) => {
  await expect(tables(page).nth(0).locator('text.name')).toHaveText(['Ann']);
});

test('guest names follow seats on a turned long table', async ({ page }) => {
  await tables(page).nth(0).locator('.table').click();
  const sheet = page.getByRole('form', { name: 'Edit table' });
  await sheet.getByLabel('Long').check();
  await sheet.getByRole('button', { name: /^Turn/ }).click();
  await sheet.getByRole('button', { name: /^Turn/ }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  // getBoundingClientRect, not boundingBox(): Playwright's WebKit reports an SVG
  // text's box at its group's origin (CI, 2026-12-13), though the page draws it right.
  const box = (locator) => locator.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  });
  const dot = await box(seat(page, 0, 0));
  const label = await box(tables(page).nth(0).locator('text.name'));
  expect(label.x).toBeGreaterThan(dot.x);
  expect(Math.abs((label.y + label.height / 2) - (dot.y + dot.height / 2))).toBeLessThan(dot.width);
});

test('zoom in makes the floor plan bigger than the screen; zoom out fits it again', async ({ page }) => {
  const wrap = await page.locator('#floor-wrap').boundingBox();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  const zoomed = await page.locator('#floor').boundingBox();
  expect(zoomed.width).toBeGreaterThan(wrap.width * 1.5);
  await page.reload();
  expect((await page.locator('#floor').boundingBox()).width).toBeGreaterThan(wrap.width * 1.5);
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Zoom out' }).click();
  expect((await page.locator('#floor').boundingBox()).width).toBeLessThanOrEqual(wrap.width + 1);
});

test('hovering a name or a seat shows the guest\'s category', async ({ page }) => {
  const tip = page.getByRole('tooltip');
  await panel(page).getByText('Bob').hover();
  await expect(tip).toHaveText('Bob · Her family · no RSVP yet');
  await page.locator('header h1').hover();
  await expect(tip).toBeHidden();
  await seat(page, 0, 0).hover();
  await expect(tip).toHaveText('Ann · Her family · no RSVP yet');
});

test('press and hold a name shows the category, and does not open the sheet @chromium', async ({ page }) => {
  const box = await panel(page).getByText('Bob').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const at = [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at });
  await expect(page.getByRole('tooltip')).toHaveText('Bob · Her family · no RSVP yet');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.getByRole('tooltip')).toBeHidden();
  await expect(page.getByRole('form', { name: 'Guest' })).toBeHidden();
});
