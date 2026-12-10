// Scope #22: merging the two phones' edits. mergePlans(base, mine, theirs):
// base is the plan both phones last agreed on, mine is this phone's, theirs
// is what the other phone already put on the server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, addCategory, pasteGuests, addTable, seatGuest, seatAt, deleteTable,
  renameGuest, setRsvp, setBackup, deleteGuest, renameTable, moveTable, setSeatCount,
  recolourCategory, deleteCategory, setCategory, unseatedGuests, mergePlans,
} from '../app/plan.js';

// Ada, Bo, Cy and Di in Friends; Table 1 and Table 2 with 4 seats each; Ada
// sits at Table 1.
function base() {
  let plan = addCategory(emptyPlan(), { name: 'Friends', colour: '#c0392b' });
  plan = pasteGuests(plan, 'Ada\nBo\nCy\nDi', plan.categories[0].id);
  plan = addTable(plan, { name: 'Table 1', x: 0, y: 0, seats: 4 });
  plan = addTable(plan, { name: 'Table 2', x: 5, y: 0, seats: 4 });
  return seatGuest(plan, id(plan, 'Ada'), plan.tables[0].id);
}
const id = (plan, name) => plan.guests.find((g) => g.name === name).id;
const guest = (plan, name) => plan.guests.find((g) => g.name === name);
const sitting = (plan, guestId) => plan.tables
  .flatMap((t) => t.seats.map((s, i) => (s.guestId === guestId ? `${t.name}:${i}` : null)))
  .filter(Boolean);

test('with no edits on either phone, the plan is unchanged and nothing clashes', () => {
  const b = base();
  const out = mergePlans(b, b, b);
  assert.deepEqual(out.plan, b);
  assert.deepEqual(out.clashes, []);
});

test('edits to different guests both survive', () => {
  const b = base();
  const mine = renameGuest(b, id(b, 'Bo'), 'Bob');
  const theirs = setRsvp(b, id(b, 'Cy'), 'yes');
  const out = mergePlans(b, mine, theirs);
  assert.equal(guest(out.plan, 'Bob').rsvp, 'invited');
  assert.equal(guest(out.plan, 'Cy').rsvp, 'yes');
  assert.deepEqual(out.clashes, []);
});

test('edits to different fields of one guest both survive', () => {
  const b = base();
  const mine = renameGuest(b, id(b, 'Bo'), 'Bob');
  const theirs = setRsvp(b, id(b, 'Bo'), 'no');
  const out = mergePlans(b, mine, theirs);
  assert.equal(guest(out.plan, 'Bob').rsvp, 'no');
  assert.deepEqual(out.clashes, []);
});

test('both rename the same guest: theirs is kept and the clash is named', () => {
  const b = base();
  const mine = renameGuest(b, id(b, 'Bo'), 'Bob');
  const theirs = renameGuest(b, id(b, 'Bo'), 'Robert');
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(out.plan.guests.map((g) => g.name), ['Ada', 'Robert', 'Cy', 'Di']);
  assert.deepEqual(out.clashes, ['Robert']);
});

test('both make the same change: no clash', () => {
  const b = base();
  const mine = renameGuest(b, id(b, 'Bo'), 'Bob');
  const out = mergePlans(b, mine, mine);
  assert.equal(guest(out.plan, 'Bob').name, 'Bob');
  assert.deepEqual(out.clashes, []);
});

test('guests added on each phone are all kept, theirs first', () => {
  const b = base();
  const mine = pasteGuests(b, 'Eve', null);
  const theirs = pasteGuests(b, 'Fay\nGus', null);
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(out.plan.guests.map((g) => g.name), ['Ada', 'Bo', 'Cy', 'Di', 'Fay', 'Gus', 'Eve']);
});

test('both seat the same guest at different tables: theirs is kept, once', () => {
  const b = base();
  const mine = seatGuest(b, id(b, 'Bo'), b.tables[0].id);
  const theirs = seatGuest(b, id(b, 'Bo'), b.tables[1].id);
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(sitting(out.plan, id(b, 'Bo')), ['Table 2:0']);
  assert.deepEqual(out.clashes, ['Bo']);
});

test('both move the same seated guest: theirs is kept and their old seat is empty', () => {
  const b = base();
  const mine = seatAt(b, id(b, 'Ada'), b.tables[0].id, 3);
  const theirs = seatGuest(b, id(b, 'Ada'), b.tables[1].id);
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(sitting(out.plan, id(b, 'Ada')), ['Table 2:0']);
});

test('both fill the same empty seat with different guests: theirs sits, mine goes unseated', () => {
  const b = base();
  const mine = seatAt(b, id(b, 'Bo'), b.tables[1].id, 0);
  const theirs = seatAt(b, id(b, 'Cy'), b.tables[1].id, 0);
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(sitting(out.plan, id(b, 'Cy')), ['Table 2:0']);
  assert.deepEqual(sitting(out.plan, id(b, 'Bo')), []);
  assert.deepEqual(out.clashes, ['Table 2']);
});

test('one deletes a table the other filled: the delete wins and its guests are unseated', () => {
  const b = base();
  const mine = deleteTable(b, b.tables[1].id);
  let theirs = seatGuest(b, id(b, 'Bo'), b.tables[1].id);
  theirs = seatGuest(theirs, id(b, 'Cy'), b.tables[1].id);
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(out.plan.tables.map((t) => t.name), ['Table 1']);
  assert.deepEqual(unseatedGuests(out.plan).map((g) => g.name), ['Bo', 'Cy', 'Di']);
  assert.deepEqual(out.clashes, ['Table 2']);
});

test('the other way round: their delete beats my edit', () => {
  const b = base();
  const mine = renameTable(seatGuest(b, id(b, 'Bo'), b.tables[1].id), b.tables[1].id, 'Top');
  const theirs = deleteTable(b, b.tables[1].id);
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(out.plan.tables.map((t) => t.name), ['Table 1']);
  assert.deepEqual(sitting(out.plan, id(b, 'Bo')), []);
  assert.deepEqual(out.clashes, ['Top']);
});

test('a deleted guest leaves the seat and backup the other phone gave them', () => {
  const b = base();
  const mine = deleteGuest(b, id(b, 'Bo'));
  let theirs = seatGuest(b, id(b, 'Bo'), b.tables[1].id);
  theirs = setBackup(theirs, b.tables[0].id, 0, id(b, 'Cy'));
  theirs = setBackup(theirs, b.tables[1].id, 0, id(b, 'Di'));
  const out = mergePlans(b, mine, theirs);
  assert.equal(out.plan.guests.some((g) => g.name === 'Bo'), false);
  assert.deepEqual(out.plan.tables[1].seats[0], { guestId: null, backupId: id(b, 'Di') });
  assert.equal(out.plan.tables[0].seats[0].backupId, id(b, 'Cy'));
});

test('one sets RSVP no while the other sets that seat\'s backup guest: both survive', () => {
  const b = base();
  const mine = setRsvp(b, id(b, 'Ada'), 'no');
  const theirs = setBackup(b, b.tables[0].id, 0, id(b, 'Bo'));
  const out = mergePlans(b, mine, theirs);
  assert.equal(guest(out.plan, 'Ada').rsvp, 'no');
  assert.equal(out.plan.tables[0].seats[0].backupId, id(b, 'Bo'));
  assert.deepEqual(out.clashes, []);
});

test('both make the same guest a backup for different seats: theirs is kept, once', () => {
  const b = base();
  const mine = setBackup(b, b.tables[0].id, 0, id(b, 'Bo'));
  const theirs = setBackup(b, b.tables[1].id, 2, id(b, 'Bo'));
  const out = mergePlans(b, mine, theirs);
  assert.equal(out.plan.tables[0].seats[0].backupId, null);
  assert.equal(out.plan.tables[1].seats[2].backupId, id(b, 'Bo'));
});

test('a guest seated in the seat they back up stops being its backup', () => {
  const b = base();
  const mine = setBackup(b, b.tables[1].id, 1, id(b, 'Bo'));
  const theirs = seatAt(b, id(b, 'Bo'), b.tables[1].id, 1);
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(out.plan.tables[1].seats[1], { guestId: id(b, 'Bo'), backupId: null });
});

test('one moves a table while the other renames it: both survive', () => {
  const b = base();
  const mine = moveTable(b, b.tables[0].id, 10, 3);
  const theirs = renameTable(b, b.tables[0].id, 'Top table');
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual([out.plan.tables[0].name, out.plan.tables[0].x, out.plan.tables[0].y],
    ['Top table', 10, 3]);
});

test('one adds seats while the other seats a guest: both survive', () => {
  const b = base();
  const mine = setSeatCount(b, b.tables[1].id, 6);
  const theirs = seatGuest(b, id(b, 'Bo'), b.tables[1].id);
  const out = mergePlans(b, mine, theirs);
  assert.equal(out.plan.tables[1].seats.length, 6);
  assert.deepEqual(sitting(out.plan, id(b, 'Bo')), ['Table 2:0']);
});

test('one removes seats the other filled: the filled seats stay', () => {
  const b = base();
  const mine = setSeatCount(b, b.tables[1].id, 2);
  const theirs = seatAt(b, id(b, 'Bo'), b.tables[1].id, 3);
  const out = mergePlans(b, mine, theirs);
  assert.equal(out.plan.tables[1].seats.length, 4);
  assert.deepEqual(sitting(out.plan, id(b, 'Bo')), ['Table 2:3']);
});

test('a deleted category leaves the guests the other phone put in it uncategorised', () => {
  let b = addCategory(base(), { name: 'Family', colour: '#2471a3' });
  const family = b.categories[1].id;
  const mine = deleteCategory(b, family);
  const theirs = setCategory(b, id(b, 'Bo'), family);
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(out.plan.categories.map((c) => c.name), ['Friends']);
  assert.equal(guest(out.plan, 'Bo').categoryId, null);
});

test('both recolour a category: theirs is kept and the clash is named', () => {
  const b = base();
  const mine = recolourCategory(b, b.categories[0].id, '#000000');
  const theirs = recolourCategory(b, b.categories[0].id, '#ffffff');
  const out = mergePlans(b, mine, theirs);
  assert.equal(out.plan.categories[0].colour, '#ffffff');
  assert.deepEqual(out.clashes, ['Friends']);
});

test('fields added by a later version of the app merge like any other', () => {
  const b = base();
  const mine = structuredClone(b);
  mine.tables[0].shape = 'long';
  const theirs = renameTable(b, b.tables[0].id, 'Top');
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual([out.plan.tables[0].name, out.plan.tables[0].shape], ['Top', 'long']);
});

test('with no common base (an old phone), theirs wins every difference', () => {
  const b = base();
  const mine = renameGuest(b, id(b, 'Bo'), 'Bob');
  const theirs = pasteGuests(b, 'Eve', null);
  const out = mergePlans(null, mine, theirs);
  assert.deepEqual(out.plan.guests.map((g) => g.name), ['Ada', 'Bo', 'Cy', 'Di', 'Eve']);
});

test('merging leaves the three plans it was given alone', () => {
  const b = base();
  const mine = seatGuest(b, id(b, 'Bo'), b.tables[0].id);
  const theirs = deleteTable(b, b.tables[0].id);
  const copies = structuredClone([b, mine, theirs]);
  mergePlans(b, mine, theirs);
  assert.deepEqual([b, mine, theirs], copies);
});

test('any list of things with ids, such as room features, merges by id', () => {
  const b = { ...base(), roomFeatures: [{ id: 'f1', name: 'Bar', x: 0, y: 0 }, { id: 'f2', name: 'Stage', x: 9, y: 0 }] };
  const mine = { ...b, roomFeatures: [{ ...b.roomFeatures[0], x: 4 }, { id: 'f3', name: 'Cake', x: 1, y: 1 }] };
  const theirs = { ...b, roomFeatures: [{ ...b.roomFeatures[0], name: 'Bar 1' }, b.roomFeatures[1]] };
  const out = mergePlans(b, mine, theirs);
  assert.deepEqual(out.plan.roomFeatures, [{ id: 'f1', name: 'Bar 1', x: 4, y: 0 },
    { id: 'f3', name: 'Cake', x: 1, y: 1 }]);
});
