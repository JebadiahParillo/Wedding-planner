// The plan module: every rule about guests, tables and seats lives here.
// Pure functions over a plain plan object; no DOM, no storage. Each change
// returns a new plan and leaves the one it was given alone.

export const PLAN_VERSION = 1;
export const FILE_FORMAT = 'wedding-plan';
export const DEFAULT_SEATS = 8;

function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function copy(plan) {
  return structuredClone(plan);
}

export function emptyPlan() {
  return { version: PLAN_VERSION, updatedAt: null, lastExportedAt: null,
    categories: [], guests: [], tables: [] };
}

export function addCategory(plan, { name, colour }) {
  const next = copy(plan);
  next.categories.push({ id: newId(), name, colour });
  return next;
}

// "Paste list": one guest per non-blank line, all in one category (or none).
export function pasteGuests(plan, text, categoryId) {
  const next = copy(plan);
  for (const line of text.split('\n')) {
    const name = line.trim();
    if (name) next.guests.push({ id: newId(), name, rsvp: 'invited', categoryId });
  }
  return next;
}

export function addTable(plan, { name, x, y, seats = DEFAULT_SEATS }) {
  const next = copy(plan);
  next.tables.push({ id: newId(), name, x, y,
    seats: Array.from({ length: seats }, () => ({ guestId: null, backupId: null })) });
  return next;
}

// Dropping a guest on a table: first empty seat; they leave any other seat.
export function seatGuest(plan, guestId, tableId) {
  const next = copy(plan);
  const table = next.tables.find((t) => t.id === tableId);
  if (!table) throw new Error('No such table');
  const already = table.seats.find((s) => s.guestId === guestId);
  if (already) return next;
  const seat = table.seats.find((s) => s.guestId === null);
  if (!seat) throw new Error(`${table.name} is full`);
  for (const t of next.tables) {
    for (const s of t.seats) if (s.guestId === guestId) s.guestId = null;
  }
  seat.guestId = guestId;
  return next;
}

// Where a guest sits, as { table, index }, or null when unseated.
function findSeat(plan, guestId) {
  for (const table of plan.tables) {
    const index = table.seats.findIndex((s) => s.guestId === guestId);
    if (index >= 0) return { table, index };
  }
  return null;
}

// Dropping a guest on a chosen seat. If someone holds it, they swap places
// with the dragged guest, or go back to unseated if the dragged guest was.
export function seatAt(plan, guestId, tableId, seatIndex) {
  const next = copy(plan);
  const table = next.tables.find((t) => t.id === tableId);
  if (!table) throw new Error('No such table');
  const seat = table.seats[seatIndex];
  if (!seat) throw new Error('No such seat');
  if (seat.guestId === guestId) return next;
  const from = findSeat(next, guestId);
  if (from) from.table.seats[from.index].guestId = seat.guestId;
  seat.guestId = guestId;
  return next;
}

export function unseatGuest(plan, guestId) {
  const next = copy(plan);
  const at = findSeat(next, guestId);
  if (at) at.table.seats[at.index].guestId = null;
  return next;
}

// Tables sit on whole grid cells, never left of or above the floor plan.
export function moveTable(plan, tableId, x, y) {
  const next = copy(plan);
  const table = next.tables.find((t) => t.id === tableId);
  if (!table) throw new Error('No such table');
  table.x = Math.max(0, Math.round(x));
  table.y = Math.max(0, Math.round(y));
  return next;
}

export function guestColour(plan, guestId) {
  const guest = plan.guests.find((g) => g.id === guestId);
  if (!guest) return null;
  return plan.categories.find((c) => c.id === guest.categoryId)?.colour ?? null;
}

export function unseatedGuests(plan) {
  const seated = new Set(plan.tables.flatMap((t) => t.seats.map((s) => s.guestId)));
  return plan.guests.filter((g) => !seated.has(g.id));
}

// Confirmed = seats showing a guest who said yes; invited = seats showing anyone.
export function tableCounts(plan, table) {
  const byId = new Map(plan.guests.map((g) => [g.id, g]));
  const shown = table.seats.map((s) => byId.get(s.guestId)).filter(Boolean);
  return { confirmed: shown.filter((g) => g.rsvp === 'yes').length,
    invited: shown.length, seats: table.seats.length };
}

export function toPlanFile(plan, savedAt) {
  return JSON.stringify({ format: FILE_FORMAT, version: PLAN_VERSION, savedAt, plan });
}

// Refuses anything that isn't a plan file, or is from a newer app, before
// the caller touches the current plan.
export function fromPlanFile(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('This is not a plan file');
  }
  if (!file || file.format !== FILE_FORMAT || typeof file.plan !== 'object') {
    throw new Error('This is not a plan file');
  }
  if (file.version > PLAN_VERSION) {
    throw new Error('This plan file is from a newer version of the app. Update the app first.');
  }
  return file.plan;
}
