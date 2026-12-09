// Scope #11: RSVPs and Backup guests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, pasteGuests, addTable, seatAt, seatGuest, setRsvp, setBackup, shownGuest, tableFlagged,
  tableCounts, backupChoices,
} from '../app/plan.js';

function setup() {
  let plan = pasteGuests(emptyPlan(), 'Ann\nBob\nCat\nDan', null);
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  const [ann, bob, cat, dan] = plan.guests.map((g) => g.id);
  const a = plan.tables[0].id;
  plan = seatAt(plan, ann, a, 0);
  plan = seatAt(plan, cat, a, 1);
  plan = setBackup(plan, a, 0, bob);
  return { plan, ann, bob, cat, dan, a };
}
const shown = (plan, i) => shownGuest(plan, plan.tables[0].seats[i])?.name ?? null;

test('a seat shows its guest while they have not said no', () => {
  const { plan } = setup();
  assert.equal(shown(plan, 0), 'Ann');
  assert.equal(tableFlagged(plan, plan.tables[0]), false);
});

test('a seat whose guest said no shows its backup guest and flags the table', () => {
  let { plan, ann } = setup();
  plan = setRsvp(plan, ann, 'no');
  assert.equal(shown(plan, 0), 'Bob');
  assert.equal(tableFlagged(plan, plan.tables[0]), true);
});

test('a backup guest stands in only while unseated and not a no themselves', () => {
  let { plan, ann, bob, a } = setup();
  plan = setRsvp(plan, ann, 'no');
  plan = setRsvp(plan, bob, 'no');
  assert.equal(shown(plan, 0), 'Ann');
  plan = setRsvp(plan, bob, 'yes');
  plan = seatAt(plan, bob, a, 5);
  assert.equal(shown(plan, 0), 'Ann');
});

test('counts follow the shown guests: confirmed = yes, invited = anyone shown', () => {
  let { plan, ann, bob, cat } = setup();
  plan = setRsvp(plan, ann, 'no');
  plan = setRsvp(plan, bob, 'yes');
  plan = setRsvp(plan, cat, 'yes');
  assert.deepEqual(tableCounts(plan, plan.tables[0]), { confirmed: 2, invited: 2, seats: 8 });
});

test('a declined guest with no backup still shows, so the flag is visible', () => {
  let { plan, cat } = setup();
  plan = setRsvp(plan, cat, 'no');
  assert.equal(shown(plan, 1), 'Cat');
  assert.equal(tableFlagged(plan, plan.tables[0]), true);
  assert.deepEqual(tableCounts(plan, plan.tables[0]), { confirmed: 0, invited: 2, seats: 8 });
});

test('setBackup can clear a backup, and refuses the seat\'s own guest', () => {
  let { plan, ann, a } = setup();
  assert.throws(() => setBackup(plan, a, 0, ann), /own seat/);
  plan = setBackup(plan, a, 0, null);
  assert.equal(plan.tables[0].seats[0].backupId, null);
});

test('backupChoices are the unseated guests who have not said no and back up no other seat', () => {
  let { plan, dan, a } = setup();
  assert.deepEqual(backupChoices(plan, a, 1).map((g) => g.name), ['Dan']);
  plan = setRsvp(plan, dan, 'no');
  assert.deepEqual(backupChoices(plan, a, 1).map((g) => g.name), []);
});

test('a guest is the backup guest for one seat at most', () => {
  const { plan, bob, a } = setup();
  assert.throws(() => setBackup(plan, a, 1, bob), /already the backup/);
  assert.deepEqual(backupChoices(plan, a, 1).map((g) => g.name), ['Dan']);
});

test('backupChoices for a seat keep its own backup guest, even after a no', () => {
  let { plan, bob, a } = setup();
  plan = setRsvp(plan, bob, 'no');
  assert.deepEqual(backupChoices(plan, a, 0).map((g) => g.name), ['Bob', 'Dan']);
});

test('seating a seat\'s backup guest in that seat clears the backup', () => {
  let { plan, bob, a } = setup();
  plan = seatAt(plan, bob, a, 0);
  assert.deepEqual(plan.tables[0].seats[0], { guestId: bob, backupId: null });
});

test('dropping a backup guest on the table clears the backup on the seat they take', () => {
  let plan = pasteGuests(emptyPlan(), 'Ann\nBob', null);
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  const [, bob] = plan.guests.map((g) => g.id);
  const a = plan.tables[0].id;
  plan = setBackup(plan, a, 0, bob);
  plan = seatGuest(plan, bob, a);
  assert.deepEqual(plan.tables[0].seats[0], { guestId: bob, backupId: null });
});
