// The app fills the screen without scrolling on every platform: the Floor
// plan and the People panel stay inside the window.
import { test, expect } from '@playwright/test';
import { addTable } from './helpers.js';

test('the floor plan fits inside the window', async ({ page }) => {
  await page.goto('./');
  await addTable(page);
  const floor = await page.locator('#floor').boundingBox();
  const { height, width } = page.viewportSize();
  expect(floor.y + floor.height).toBeLessThanOrEqual(height + 1);
  expect(floor.x + floor.width).toBeLessThanOrEqual(width + 1);
  expect(floor.height).toBeGreaterThan(height / 2);
});
