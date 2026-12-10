// Scope #18: Room features, such as a dance floor, on the Floor plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, addTable, addRoomFeature, moveRoomFeature, editRoomFeature, deleteRoomFeature,
  nextTableSpot, upgradePlan, tableSize, MAX_FEATURE_SIZE,
} from '../app/plan.js';

test('an empty plan has no room features', () => {
  assert.deepEqual(emptyPlan().roomFeatures, []);
});

test('a plan from before room features opens with none', () => {
  const old = emptyPlan();
  delete old.roomFeatures;
  assert.deepEqual(upgradePlan(old).roomFeatures, []);
});

test('a new room feature is a 6 by 4 dance floor below every table', () => {
  let plan = addTable(emptyPlan(), { name: 'A', x: 0, y: 0 });
  plan = addTable(plan, { name: 'B', x: 0, y: 5 });
  plan = addRoomFeature(plan);
  const f = plan.roomFeatures[0];
  assert.equal(f.name, 'Dance floor');
  assert.deepEqual([f.width, f.height], [6, 4]);
  const bottom = 5 + tableSize(plan.tables[1]).height / 2;
  assert.ok(f.y >= bottom, 'its top edge is below table B');
  assert.equal(f.x, 0);
  assert.ok(f.id);
});

test('on an empty floor plan the first room feature sits at the top left', () => {
  const f = addRoomFeature(emptyPlan()).roomFeatures[0];
  assert.deepEqual([f.x, f.y], [0, 0]); // x, y: its top left corner, in grid cells
});

test('moveRoomFeature snaps to whole grid cells and stays on the floor plan', () => {
  let plan = addRoomFeature(emptyPlan());
  const id = plan.roomFeatures[0].id;
  plan = moveRoomFeature(plan, id, 7.6, 2.2);
  assert.deepEqual([plan.roomFeatures[0].x, plan.roomFeatures[0].y], [8, 2]);
  plan = moveRoomFeature(plan, id, -3, -1);
  assert.deepEqual([plan.roomFeatures[0].x, plan.roomFeatures[0].y], [0, 0]);
});

test('editRoomFeature renames and resizes; a blank name or a bad size is refused', () => {
  let plan = addRoomFeature(emptyPlan());
  const id = plan.roomFeatures[0].id;
  plan = editRoomFeature(plan, id, { name: ' Stage ', width: 10, height: 3 });
  assert.deepEqual([plan.roomFeatures[0].name, plan.roomFeatures[0].width, plan.roomFeatures[0].height],
    ['Stage', 10, 3]);
  assert.throws(() => editRoomFeature(plan, id, { name: ' ', width: 2, height: 2 }), /needs a name/);
  for (const size of [0, MAX_FEATURE_SIZE + 1, 2.5]) {
    assert.throws(() => editRoomFeature(plan, id, { name: 'Bar', width: size, height: 2 }),
      new RegExp(`1 to ${MAX_FEATURE_SIZE}`));
  }
});

test('deleteRoomFeature removes only that feature and touches no table', () => {
  let plan = addTable(emptyPlan(), { name: 'A', x: 0, y: 0 });
  plan = addRoomFeature(addRoomFeature(plan));
  const [first, second] = plan.roomFeatures;
  plan = deleteRoomFeature(plan, first.id);
  assert.deepEqual(plan.roomFeatures.map((f) => f.id), [second.id]);
  assert.equal(plan.tables.length, 1);
  assert.throws(() => deleteRoomFeature(plan, 'nope'), /No such room feature/);
});

test('Add table keeps clear of room features', () => {
  const plan = addRoomFeature(emptyPlan());
  const f = plan.roomFeatures[0];
  const spot = nextTableSpot(plan);
  const half = tableSize({ shape: 'round', seats: Array(8).fill(null) }).width / 2;
  const clear = spot.x - half >= f.x + f.width || spot.x + half <= f.x
    || spot.y - half >= f.y + f.height || spot.y + half <= f.y;
  assert.ok(clear, `new table at ${spot.x},${spot.y} is on the dance floor`);
});
