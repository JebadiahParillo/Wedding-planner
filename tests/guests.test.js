// Scope #10: Guests, Categories and the People panel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyPlan, pasteGuests, addTable, seatGuest, addCategory, addGuest, renameGuest, setCategory,
  setRsvp, deleteGuest, renameCategory, recolourCategory, deleteCategory, peopleList, guestTable,
  setBackup,
} from '../app/plan.js';

function setup() {
  let plan = addCategory(emptyPlan(), { name: 'Her family', colour: '#c0392b' });
  plan = addCategory(plan, { name: 'Work', colour: '#2471a3' });
  const [fam, work] = plan.categories.map((c) => c.id);
  plan = pasteGuests(plan, 'Ann\nBob', fam);
  plan = pasteGuests(plan, 'Cat', work);
  plan = pasteGuests(plan, 'Dan', null);
  plan = addTable(plan, { name: 'A', x: 0, y: 0 });
  const [ann, bob, cat, dan] = plan.guests.map((g) => g.id);
  return { plan, fam, work, ann, bob, cat, dan, a: plan.tables[0].id };
}
const names = (guests) => guests.map((g) => g.name);

test('addGuest adds one invited guest; a blank name is refused', () => {
  let { plan, work } = setup();
  plan = addGuest(plan, { name: ' Eve ', categoryId: work });
  assert.deepEqual(plan.guests.at(-1), { ...plan.guests.at(-1), name: 'Eve', rsvp: 'invited', categoryId: work });
  assert.throws(() => addGuest(plan, { name: ' ', categoryId: null }), /needs a name/);
});

test('renameGuest, setCategory and setRsvp change one guest', () => {
  let { plan, ann, work } = setup();
  plan = renameGuest(plan, ann, 'Annie');
  plan = setCategory(plan, ann, work);
  plan = setRsvp(plan, ann, 'yes');
  assert.deepEqual(plan.guests[0], { id: ann, name: 'Annie', rsvp: 'yes', categoryId: work });
  plan = setCategory(plan, ann, null);
  assert.equal(plan.guests[0].categoryId, null);
  assert.throws(() => setRsvp(plan, ann, 'maybe'), /RSVP/);
  assert.throws(() => renameGuest(plan, ann, ''), /needs a name/);
});

test('deleteGuest empties their seat and clears them as a backup guest', () => {
  let { plan, ann, bob, a } = setup();
  plan = seatGuest(plan, ann, a);
  plan = setBackup(plan, a, 0, bob);
  plan = deleteGuest(plan, bob);
  assert.equal(plan.tables[0].seats[0].backupId, null);
  plan = deleteGuest(plan, ann);
  assert.equal(plan.tables[0].seats[0].guestId, null);
  assert.deepEqual(names(plan.guests), ['Cat', 'Dan']);
});

test('categories can be renamed and recoloured; deleting one leaves its guests uncategorised', () => {
  let { plan, fam } = setup();
  plan = renameCategory(plan, fam, 'His family');
  plan = recolourCategory(plan, fam, '#229954');
  assert.deepEqual(plan.categories[0], { id: fam, name: 'His family', colour: '#229954' });
  plan = deleteCategory(plan, fam);
  assert.equal(plan.categories.length, 1);
  assert.deepEqual(plan.guests.filter((g) => g.categoryId === null).map((g) => g.name), ['Ann', 'Bob', 'Dan']);
  assert.throws(() => renameCategory(plan, plan.categories[0].id, ' '), /needs a name/);
});

test('peopleList shows unseated guests by default, or all, or those with no RSVP yet', () => {
  let { plan, ann, bob, a } = setup();
  plan = seatGuest(plan, ann, a);
  plan = setRsvp(plan, bob, 'no');
  assert.deepEqual(names(peopleList(plan, {})), ['Bob', 'Cat', 'Dan']);
  assert.deepEqual(names(peopleList(plan, { show: 'all' })), ['Ann', 'Bob', 'Cat', 'Dan']);
  assert.deepEqual(names(peopleList(plan, { show: 'no-rsvp' })), ['Ann', 'Cat', 'Dan']);
});

test('peopleList filters by category, or by uncategorised', () => {
  const { plan, fam } = setup();
  assert.deepEqual(names(peopleList(plan, { categoryId: fam })), ['Ann', 'Bob']);
  assert.deepEqual(names(peopleList(plan, { categoryId: 'none' })), ['Dan']);
  assert.deepEqual(names(peopleList(plan, { categoryId: 'any' })), ['Ann', 'Bob', 'Cat', 'Dan']);
});

test('guestTable names the table a guest sits at, or null', () => {
  let { plan, ann, bob, a } = setup();
  plan = seatGuest(plan, ann, a);
  assert.equal(guestTable(plan, ann).id, a);
  assert.equal(guestTable(plan, bob), null);
});

test('pasteIntoCategory uses a category by name, or adds it with the next colour', async () => {
  const { pasteIntoCategory } = await import('../app/plan.js');
  const colours = ['#111111', '#222222', '#333333'];
  let plan = pasteIntoCategory(emptyPlan(), 'Ann', ' Work ', colours);
  plan = pasteIntoCategory(plan, 'Bob', 'Work', colours);
  plan = pasteIntoCategory(plan, 'Cat', 'Friends', colours);
  plan = pasteIntoCategory(plan, 'Dan', '', colours);
  assert.deepEqual(plan.categories.map((c) => [c.name, c.colour]),
    [['Work', '#111111'], ['Friends', '#222222']]);
  assert.deepEqual(plan.guests.map((g) => g.categoryId),
    [plan.categories[0].id, plan.categories[0].id, plan.categories[1].id, null]);
});

test('guestSummary names the guest, their category and RSVP', async () => {
  const { guestSummary } = await import('../app/plan.js');
  let { plan, ann, dan } = setup();
  plan = setRsvp(plan, ann, 'yes');
  assert.equal(guestSummary(plan, ann), 'Ann · Her family · RSVP yes');
  assert.equal(guestSummary(plan, dan), 'Dan · Uncategorised · no RSVP yet');
  assert.equal(guestSummary(plan, 'nobody'), '');
});
