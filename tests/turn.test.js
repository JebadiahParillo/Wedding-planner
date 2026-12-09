// Scope #17: turning a Table in 45° steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, addTable, setShape, turnTable, seatSpots, tableSize, upgradePlan, SEAT_RADIUS,
} from '../app/plan.js';

const table = (shape, count, turn) => ({ id: 't', name: 'T', x: 0, y: 0, shape, turn,
  seats: Array.from({ length: count }, () => ({ guestId: null, backupId: null })) });
const close = (a, b) => Math.abs(a - b) < 1e-9;

test('a new table is not turned; each turn adds 45°, and 180° is back to 0', () => {
  let plan = addTable(emptyPlan(), { name: 'A', x: 0, y: 0 });
  const id = plan.tables[0].id;
  assert.equal(plan.tables[0].turn, 0);
  const turns = [];
  for (let i = 0; i < 4; i++) {
    plan = turnTable(plan, id);
    turns.push(plan.tables[0].turn);
  }
  assert.deepEqual(turns, [45, 90, 135, 0]);
});

test('turning keeps every seat and its guest', () => {
  let plan = addTable(emptyPlan(), { name: 'A', x: 0, y: 0 });
  const before = plan.tables[0].seats;
  plan = turnTable(plan, plan.tables[0].id);
  assert.deepEqual(plan.tables[0].seats, before);
});

test('a long table turned 90° has its seats down the left and right, turned clockwise', () => {
  const flat = seatSpots(table('long', 8, 0));
  const turned = seatSpots(table('long', 8, 90));
  flat.forEach((s, i) => {
    assert.ok(close(turned[i].x, -s.y), `seat ${i + 1} x`);
    assert.ok(close(turned[i].y, s.x), `seat ${i + 1} y`);
  });
});

for (const shape of ['round', 'long', 'square', 'head']) {
  test(`${shape} turned 45°: no two seats overlap and all sit inside tableSize`, () => {
    const t = table(shape, 20, 45);
    const spots = seatSpots(t);
    const { width, height } = tableSize(t);
    for (let i = 0; i < spots.length; i++) {
      assert.ok(Math.abs(spots[i].x) + SEAT_RADIUS <= width / 2 + 1e-9);
      assert.ok(Math.abs(spots[i].y) + SEAT_RADIUS <= height / 2 + 1e-9);
      for (let j = i + 1; j < spots.length; j++) {
        assert.ok(Math.hypot(spots[i].x - spots[j].x, spots[i].y - spots[j].y) >= 2 * SEAT_RADIUS - 1e-9);
      }
    }
  });
}

test('a long table turned 90° swaps its width and height', () => {
  const flat = tableSize(table('long', 12, 0));
  const turned = tableSize(table('long', 12, 90));
  assert.ok(close(turned.width, flat.height) && close(turned.height, flat.width));
});

test('a plan from before turning opens with every table at 0°', () => {
  let plan = addTable(emptyPlan(), { name: 'A', x: 0, y: 0 });
  plan = setShape(plan, plan.tables[0].id, 'long');
  delete plan.tables[0].turn;
  assert.equal(upgradePlan(plan).tables[0].turn, 0);
});
