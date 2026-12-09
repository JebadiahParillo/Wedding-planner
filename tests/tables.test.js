// Scope #9: set up Tables.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, pasteGuests, addTable, seatGuest, seatAt, renameTable, setSeatCount, deleteTable,
  nextTableSpot, unseatedGuests, TABLE_STEP,
} from '../app/plan.js';

function setup() {
  let plan = pasteGuests(emptyPlan(), 'Ann\nBob', null);
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  return { plan, a: plan.tables[0].id, ann: plan.guests[0].id, bob: plan.guests[1].id };
}

test('renameTable changes the name; a blank name is refused', () => {
  let { plan, a } = setup();
  plan = renameTable(plan, a, '  Top table ');
  assert.equal(plan.tables[0].name, 'Top table');
  assert.throws(() => renameTable(plan, a, '  '), /needs a name/);
});

test('setSeatCount adds empty seats at the end', () => {
  let { plan, a, ann } = setup();
  plan = seatGuest(plan, ann, a);
  plan = setSeatCount(plan, a, 10);
  assert.equal(plan.tables[0].seats.length, 10);
  assert.equal(plan.tables[0].seats[0].guestId, ann);
  assert.deepEqual(plan.tables[0].seats[9], { guestId: null, backupId: null });
});

test('setSeatCount removes empty seats from the end', () => {
  let { plan, a, ann } = setup();
  plan = seatGuest(plan, ann, a);
  plan = setSeatCount(plan, a, 6);
  assert.equal(plan.tables[0].seats.length, 6);
  assert.equal(plan.tables[0].seats[0].guestId, ann);
});

test('setSeatCount refuses to remove a seat a guest holds', () => {
  let { plan, a, ann } = setup();
  plan = seatAt(plan, ann, a, 7);
  assert.throws(() => setSeatCount(plan, a, 6), /Ann/);
});

test('setSeatCount keeps between 1 and 20 seats', () => {
  const { plan, a } = setup();
  assert.throws(() => setSeatCount(plan, a, 0), /1 to 20/);
  assert.throws(() => setSeatCount(plan, a, 21), /1 to 20/);
  assert.throws(() => setSeatCount(plan, a, 2.5), /1 to 20/);
});

test('deleteTable sends its guests back to unseated', () => {
  let { plan, a, ann, bob } = setup();
  plan = seatGuest(plan, ann, a);
  plan = seatGuest(plan, bob, a);
  plan = deleteTable(plan, a);
  assert.equal(plan.tables.length, 0);
  assert.equal(unseatedGuests(plan).length, 2);
});

test('nextTableSpot fills rows of four, skipping spots a table already covers', () => {
  let plan = emptyPlan();
  const spots = [];
  for (let i = 0; i < 5; i++) {
    const spot = nextTableSpot(plan);
    spots.push([spot.x, spot.y]);
    plan = addTable(plan, { name: `T${i}`, ...spot });
  }
  const s = TABLE_STEP;
  assert.deepEqual(spots, [[0, 0], [s, 0], [2 * s, 0], [3 * s, 0], [0, s]]);
  plan = addTable(emptyPlan(), { name: 'Moved', x: 0, y: 1 });
  assert.deepEqual(nextTableSpot(plan), { x: s, y: 0 });
});
