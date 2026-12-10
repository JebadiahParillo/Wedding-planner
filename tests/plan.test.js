// Walking-skeleton tests for the plan module: the one path through the rules
// that the end-to-end test also takes. Later scopes add the rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, addCategory, pasteGuests, addTable, seatGuest,
  tableCounts, unseatedGuests, toPlanFile, fromPlanFile,
} from '../app/plan.js';

function planWithGuests() {
  let plan = emptyPlan();
  plan = addCategory(plan, { name: 'Her family', colour: '#c0392b' });
  const categoryId = plan.categories[0].id;
  plan = pasteGuests(plan, 'Ann\n  Bob \n\nCat\n', categoryId);
  return { plan, categoryId };
}

test('an empty plan has version 2 and nothing in it', () => {
  const plan = emptyPlan();
  assert.equal(plan.version, 2);
  assert.deepEqual([plan.categories, plan.guests, plan.tables], [[], [], []]);
});

test('paste list adds one invited guest per non-blank line, in the category', () => {
  const { plan, categoryId } = planWithGuests();
  assert.deepEqual(plan.guests.map((g) => g.name), ['Ann', 'Bob', 'Cat']);
  for (const g of plan.guests) {
    assert.equal(g.rsvp, 'invited');
    assert.equal(g.categoryId, categoryId);
  }
  assert.equal(new Set(plan.guests.map((g) => g.id)).size, 3);
});

test('two guests may share a name', () => {
  const plan = pasteGuests(emptyPlan(), 'Sam\nSam', null);
  assert.equal(plan.guests.length, 2);
  assert.notEqual(plan.guests[0].id, plan.guests[1].id);
});

test('a new table has 8 empty seats', () => {
  const plan = addTable(emptyPlan(), { name: 'Table 1', x: 2, y: 3 });
  const [table] = plan.tables;
  assert.equal(table.seats.length, 8);
  assert.ok(table.seats.every((s) => s.guestId === null && s.backupId === null));
  assert.deepEqual([table.name, table.x, table.y], ['Table 1', 2, 3]);
});

test('dropping a guest on a table takes its first empty seat', () => {
  let { plan } = planWithGuests();
  plan = addTable(plan, { name: 'Table 1', x: 0, y: 0 });
  const tableId = plan.tables[0].id;
  plan = seatGuest(plan, plan.guests[0].id, tableId);
  plan = seatGuest(plan, plan.guests[1].id, tableId);
  assert.deepEqual(plan.tables[0].seats.slice(0, 3).map((s) => s.guestId),
    [plan.guests[0].id, plan.guests[1].id, null]);
  assert.deepEqual(unseatedGuests(plan).map((g) => g.name), ['Cat']);
});

test('seating a guest takes them out of any other seat', () => {
  let { plan } = planWithGuests();
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  plan = addTable(plan, { name: 'B', x: 4, y: 0 });
  const ann = plan.guests[0].id;
  plan = seatGuest(plan, ann, plan.tables[0].id);
  plan = seatGuest(plan, ann, plan.tables[1].id);
  assert.ok(plan.tables[0].seats.every((s) => s.guestId !== ann));
  assert.equal(plan.tables[1].seats[0].guestId, ann);
});

test('a full table refuses another guest', () => {
  let plan = pasteGuests(emptyPlan(), Array.from({ length: 9 }, (_, i) => `G${i}`).join('\n'), null);
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  const tableId = plan.tables[0].id;
  for (const g of plan.guests.slice(0, 8)) plan = seatGuest(plan, g.id, tableId);
  assert.throws(() => seatGuest(plan, plan.guests[8].id, tableId), /full/);
});

test('counts: confirmed and invited out of seats', () => {
  let { plan } = planWithGuests();
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  plan = seatGuest(plan, plan.guests[0].id, plan.tables[0].id);
  assert.deepEqual(tableCounts(plan, plan.tables[0]), { confirmed: 0, invited: 1, seats: 8 });
});

test('changes return a new plan and leave the old one alone', () => {
  const before = emptyPlan();
  const after = addTable(before, { name: 'A', x: 0, y: 0 });
  assert.equal(before.tables.length, 0);
  assert.equal(after.tables.length, 1);
});

test('a plan file round-trips to the same plan', () => {
  let { plan } = planWithGuests();
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  plan = seatGuest(plan, plan.guests[0].id, plan.tables[0].id);
  const text = toPlanFile(plan, '2026-12-09T20:00:00.000Z');
  const file = JSON.parse(text);
  assert.equal(file.format, 'wedding-plan');
  assert.equal(file.version, 2);
  assert.equal(file.savedAt, '2026-12-09T20:00:00.000Z');
  assert.deepEqual(fromPlanFile(text), plan);
});

test('a newer plan file is refused', () => {
  const text = JSON.stringify({ format: 'wedding-plan', version: 3, plan: emptyPlan() });
  assert.throws(() => fromPlanFile(text), /newer version/);
});

test('a file that is not a plan file is refused', () => {
  assert.throws(() => fromPlanFile('{"hello":1}'), /not a plan file/);
  assert.throws(() => fromPlanFile('not json'), /not a plan file/);
});
