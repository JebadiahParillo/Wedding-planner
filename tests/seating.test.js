// Scope #8: seat at a chosen Seat, swap, unseat, move a Table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, pasteGuests, addTable, seatGuest, seatAt, unseatGuest, moveTable,
  unseatedGuests, guestColour, addCategory,
} from '../app/plan.js';

function setup() {
  let plan = pasteGuests(emptyPlan(), 'Ann\nBob\nCat', null);
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  plan = addTable(plan, { name: 'B', x: 6, y: 0 });
  const [ann, bob, cat] = plan.guests.map((g) => g.id);
  const [a, b] = plan.tables.map((t) => t.id);
  return { plan, ann, bob, cat, a, b };
}

test('seatAt puts the guest in that seat and out of any other', () => {
  let { plan, ann, a, b } = setup();
  plan = seatGuest(plan, ann, a);
  plan = seatAt(plan, ann, b, 3);
  assert.equal(plan.tables[1].seats[3].guestId, ann);
  assert.ok(plan.tables[0].seats.every((s) => s.guestId !== ann));
});

test('seatAt on an occupied seat swaps when the guest came from a seat', () => {
  let { plan, ann, bob, a, b } = setup();
  plan = seatAt(plan, ann, a, 0);
  plan = seatAt(plan, bob, b, 2);
  plan = seatAt(plan, ann, b, 2);
  assert.equal(plan.tables[1].seats[2].guestId, ann);
  assert.equal(plan.tables[0].seats[0].guestId, bob);
});

test('seatAt on an occupied seat sends its guest to unseated when the guest was unseated', () => {
  let { plan, ann, bob, a } = setup();
  plan = seatAt(plan, bob, a, 1);
  plan = seatAt(plan, ann, a, 1);
  assert.equal(plan.tables[0].seats[1].guestId, ann);
  assert.deepEqual(unseatedGuests(plan).map((g) => g.name), ['Bob', 'Cat']);
});

test('seatAt on the seat the guest already holds changes nothing', () => {
  let { plan, ann, a } = setup();
  plan = seatAt(plan, ann, a, 4);
  const again = seatAt(plan, ann, a, 4);
  assert.deepEqual(again, plan);
});

test('seatAt refuses a seat that does not exist', () => {
  const { plan, ann, a } = setup();
  assert.throws(() => seatAt(plan, ann, a, 8), /No such seat/);
});

test('unseatGuest empties their seat', () => {
  let { plan, ann, a } = setup();
  plan = seatGuest(plan, ann, a);
  plan = unseatGuest(plan, ann);
  assert.ok(plan.tables[0].seats.every((s) => s.guestId === null));
  assert.equal(unseatedGuests(plan).length, 3);
});

test('moveTable snaps to whole grid cells and stays on the floor plan', () => {
  let { plan, a } = setup();
  plan = moveTable(plan, a, 3.6, 7.2);
  assert.deepEqual([plan.tables[0].x, plan.tables[0].y], [4, 7]);
  plan = moveTable(plan, a, -2.4, -1);
  assert.deepEqual([plan.tables[0].x, plan.tables[0].y], [0, 0]);
});

test('guestColour is the guest category colour, or null', () => {
  let plan = addCategory(emptyPlan(), { name: 'Work', colour: '#2471a3' });
  plan = pasteGuests(plan, 'Ann', plan.categories[0].id);
  plan = pasteGuests(plan, 'Bob', null);
  assert.equal(guestColour(plan, plan.guests[0].id), '#2471a3');
  assert.equal(guestColour(plan, plan.guests[1].id), null);
  assert.equal(guestColour(plan, null), null);
});
