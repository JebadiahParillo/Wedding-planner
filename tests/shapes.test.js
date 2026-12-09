// Scope #16: Table shapes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, pasteGuests, addTable, seatAt, setShape, seatSpots, tableSize, nextTableSpot,
  fromPlanFile, upgradePlan, SHAPES, SEAT_RADIUS,
} from '../app/plan.js';

const table = (shape, count) => ({ id: 't', name: 'T', x: 0, y: 0, shape,
  seats: Array.from({ length: count }, () => ({ guestId: null, backupId: null })) });

test('a new table is round', () => {
  const plan = addTable(emptyPlan(), { name: 'A', x: 0, y: 0 });
  assert.equal(plan.tables[0].shape, 'round');
});

test('there are four shapes: round, long, square and head table', () => {
  assert.deepEqual(SHAPES, ['round', 'long', 'square', 'head']);
});

for (const shape of ['round', 'long', 'square', 'head']) {
  for (const count of [1, 2, 7, 8, 20]) {
    test(`${shape} with ${count} seats: one spot per seat, no two overlapping, all inside tableSize`, () => {
      const t = table(shape, count);
      const spots = seatSpots(t);
      assert.equal(spots.length, count);
      for (let i = 0; i < spots.length; i++) {
        for (let j = i + 1; j < spots.length; j++) {
          const d = Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y);
          assert.ok(d >= 2 * SEAT_RADIUS, `seats ${i + 1} and ${j + 1} overlap (${d.toFixed(2)})`);
        }
      }
      const { width, height } = tableSize(t);
      for (const s of spots) {
        assert.ok(Math.abs(s.x) + SEAT_RADIUS <= width / 2 + 1e-9, `seat sticks out sideways`);
        assert.ok(Math.abs(s.y) + SEAT_RADIUS <= height / 2 + 1e-9, `seat sticks out up or down`);
      }
    });
  }
}

test('long and head tables grow with their seats; round and square stay compact', () => {
  for (const shape of ['long', 'head']) {
    assert.ok(tableSize(table(shape, 20)).width > tableSize(table(shape, 8)).width, shape);
  }
  assert.equal(tableSize(table('round', 8)).width, tableSize(table('round', 4)).width);
});

test('a head table seats everyone on one side, facing the room', () => {
  const ys = new Set(seatSpots(table('head', 6)).map((s) => s.y));
  assert.equal(ys.size, 1);
  assert.ok([...ys][0] < 0);
});

test('a long table seats guests down both sides, none on the ends', () => {
  const spots = seatSpots(table('long', 8));
  assert.equal(spots.filter((s) => s.y < 0).length, 4);
  assert.equal(spots.filter((s) => s.y > 0).length, 4);
  assert.equal(new Set(spots.map((s) => s.x)).size, 4);
});

test('a square table spreads its seats over the four sides', () => {
  const spots = seatSpots(table('square', 8));
  const sides = { top: 0, bottom: 0, left: 0, right: 0 };
  for (const s of spots) {
    if (Math.abs(s.y) > Math.abs(s.x)) sides[s.y < 0 ? 'top' : 'bottom']++;
    else sides[s.x < 0 ? 'left' : 'right']++;
  }
  assert.deepEqual(sides, { top: 2, bottom: 2, left: 2, right: 2 });
});

test('setShape changes the shape and keeps every guest in their seat', () => {
  let plan = pasteGuests(emptyPlan(), 'Ann\nBob', null);
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  const id = plan.tables[0].id;
  plan = seatAt(plan, plan.guests[0].id, id, 2);
  plan = seatAt(plan, plan.guests[1].id, id, 5);
  const seats = plan.tables[0].seats;
  for (const shape of SHAPES) {
    plan = setShape(plan, id, shape);
    assert.equal(plan.tables[0].shape, shape);
    assert.deepEqual(plan.tables[0].seats, seats);
  }
  assert.throws(() => setShape(plan, id, 'oval'), /round, long, square or head/);
});

test('a version 1 plan file opens with round tables and every guest in the same seat', () => {
  let plan = pasteGuests(emptyPlan(), 'Ann\nBob', null);
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  plan = seatAt(plan, plan.guests[1].id, plan.tables[0].id, 3);
  const v1 = structuredClone(plan);
  v1.version = 1;
  for (const t of v1.tables) delete t.shape;
  const opened = fromPlanFile(JSON.stringify({ format: 'wedding-plan', version: 1, plan: v1 }));
  assert.equal(opened.version, 2);
  assert.equal(opened.tables[0].shape, 'round');
  assert.deepEqual(opened.tables[0].seats, plan.tables[0].seats);
  assert.deepEqual(opened.guests, plan.guests);
});

test('upgradePlan leaves a version 2 plan as it is', () => {
  let plan = addTable(emptyPlan(), { name: 'A', x: 0, y: 0 });
  plan = setShape(plan, plan.tables[0].id, 'long');
  assert.deepEqual(upgradePlan(plan), plan);
});

test('nextTableSpot keeps clear of a long table that reaches past one step', () => {
  let plan = addTable(emptyPlan(), { name: 'Long', x: 0, y: 0, seats: 20 });
  plan = setShape(plan, plan.tables[0].id, 'long');
  const spot = nextTableSpot(plan);
  const fresh = tableSize(table('round', 8));
  const long = tableSize(plan.tables[0]);
  const apartX = Math.abs(spot.x) >= (long.width + fresh.width) / 2;
  const apartY = Math.abs(spot.y) >= (long.height + fresh.height) / 2;
  assert.ok(apartX || apartY, `new table at ${spot.x},${spot.y} touches the long table`);
});
