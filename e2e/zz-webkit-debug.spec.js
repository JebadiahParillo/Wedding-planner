// TEMPORARY: logs what WebKit measures for names.spec's turned-table test. Remove before merge.
import { test } from '@playwright/test';
import { dragTo, pasteGuests, panel, tables, seat, addTable } from './helpers.js';
test('debug turned-table name positions', async ({ page, browserName }, info) => {
  await page.goto('./');
  await pasteGuests(page, 'Ann\nBob', 'Her family');
  await addTable(page);
  await dragTo(page, panel(page).getByText('Ann'), seat(page, 0, 0));
  const before = { dot: await seat(page, 0, 0).boundingBox(), label: await tables(page).nth(0).locator('text.name').boundingBox() };
  await tables(page).nth(0).locator('.table').click();
  const sheet = page.getByRole('form', { name: 'Edit table' });
  await sheet.getByLabel('Long').check();
  await sheet.getByRole('button', { name: /^Turn/ }).click();
  await sheet.getByRole('button', { name: /^Turn/ }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  const after = await page.evaluate(() => {
    const g = document.querySelector('#floor [data-table-id]');
    const r = (el) => { const b = el.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((n) => +n.toFixed(1)); };
    const dot = g.querySelector('[data-seat-index="0"]');
    const name = g.querySelector('text.name');
    return { vb: document.querySelector('#floor').getAttribute('viewBox'), floor: r(document.querySelector('#floor')),
      g: g.getAttribute('transform'), dot: r(dot), dotAttr: [dot.getAttribute('cx'), dot.getAttribute('cy')],
      name: r(name), nameAttr: [name.getAttribute('x'), name.getAttribute('y'), name.getAttribute('class')],
      anchor: getComputedStyle(name).textAnchor, bbox: (() => { const b = name.getBBox(); return [b.x, b.y, b.width, b.height]; })(),
      ctm: (() => { const m = g.getScreenCTM(); return [m.a, m.e, m.f]; })(), seats: g.querySelectorAll('circle.seat').length };
  });
  const pw = { dot: await seat(page, 0, 0).boundingBox(), label: await tables(page).nth(0).locator('text.name').boundingBox() };
  // CI's github reporter hides console output of passing tests, so fail to show it.
  throw new Error(`WPDEBUG ${info.project.name} ${browserName} ${JSON.stringify({ before, after, pw })}`);
});
