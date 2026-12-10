// The plan module: every rule about guests, tables and seats lives here.
// Pure functions over a plain plan object; no DOM, no storage. Each change
// returns a new plan and leaves the one it was given alone.

export const PLAN_VERSION = 2;
export const FILE_FORMAT = 'wedding-plan';
export const DEFAULT_SEATS = 8;
export const RSVPS = ['invited', 'yes', 'no'];
export const MAX_SEATS = 20;
export const TABLE_STEP = 9; // grid cells between new tables (room for names)
export const SHAPES = ['round', 'long', 'square', 'head'];
export const MAX_FEATURE_SIZE = 40; // grid cells, either way
export const TURN_STEP = 45; // degrees; a table turns 0, 45, 90 or 135
export const SEAT_RADIUS = 0.4; // grid cells
const SEAT_GAP = 1; // grid cells between neighbouring seats' centres
const SEAT_OUT = 0.5; // how far a seat's centre sits outside the table's edge
const DEPTH = 2; // across a long or head table, and the shortest side of any table
const TABLES_PER_ROW = 4;

function newId() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function copy(plan) {
  return structuredClone(plan);
}

export function emptyPlan() {
  return { version: PLAN_VERSION, updatedAt: null, lastExportedAt: null,
    categories: [], guests: [], tables: [], roomFeatures: [] };
}

export function addCategory(plan, { name, colour }) {
  const next = copy(plan);
  next.categories.push({ id: newId(), name: needName(name, 'category'), colour });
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

function needName(name, what) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error(`A ${what} needs a name`);
  return trimmed;
}

function findGuest(plan, guestId) {
  const guest = plan.guests.find((g) => g.id === guestId);
  if (!guest) throw new Error('No such guest');
  return guest;
}

function findCategory(plan, categoryId) {
  const category = plan.categories.find((c) => c.id === categoryId);
  if (!category) throw new Error('No such category');
  return category;
}

export function addGuest(plan, { name, categoryId }) {
  const next = copy(plan);
  next.guests.push({ id: newId(), name: needName(name, 'guest'), rsvp: 'invited', categoryId });
  return next;
}

export function renameGuest(plan, guestId, name) {
  const next = copy(plan);
  findGuest(next, guestId).name = needName(name, 'guest');
  return next;
}

export function setCategory(plan, guestId, categoryId) {
  const next = copy(plan);
  if (categoryId !== null) findCategory(next, categoryId);
  findGuest(next, guestId).categoryId = categoryId;
  return next;
}

export function setRsvp(plan, guestId, rsvp) {
  if (!RSVPS.includes(rsvp)) throw new Error(`RSVP is one of ${RSVPS.join(', ')}`);
  const next = copy(plan);
  findGuest(next, guestId).rsvp = rsvp;
  return next;
}

// Empties their seat and clears them as anyone's backup guest.
export function deleteGuest(plan, guestId) {
  const next = copy(plan);
  next.guests = next.guests.filter((g) => g.id !== guestId);
  for (const t of next.tables) {
    for (const s of t.seats) {
      if (s.guestId === guestId) s.guestId = null;
      if (s.backupId === guestId) s.backupId = null;
    }
  }
  return next;
}

export function renameCategory(plan, categoryId, name) {
  const next = copy(plan);
  findCategory(next, categoryId).name = needName(name, 'category');
  return next;
}

export function recolourCategory(plan, categoryId, colour) {
  const next = copy(plan);
  findCategory(next, categoryId).colour = colour;
  return next;
}

// Its guests stay, uncategorised.
export function deleteCategory(plan, categoryId) {
  const next = copy(plan);
  next.categories = next.categories.filter((c) => c.id !== categoryId);
  for (const g of next.guests) if (g.categoryId === categoryId) g.categoryId = null;
  return next;
}

// "Paste list" into a category named by the couple: an existing one with
// that name, a new one (with the next colour) if there is none, or none if blank.
export function pasteIntoCategory(plan, text, categoryName, colours) {
  const name = categoryName.trim();
  if (!name) return pasteGuests(plan, text, null);
  let next = plan;
  let category = next.categories.find((c) => c.name === name);
  if (!category) {
    next = addCategory(next, { name, colour: colours[next.categories.length % colours.length] });
    category = next.categories.at(-1);
  }
  return pasteGuests(next, text, category.id);
}

// Opening an older plan or plan file fills in what newer versions added, so
// nothing already entered changes: version 1 tables become round and unturned.
export function upgradePlan(plan) {
  const next = copy(plan);
  next.version = PLAN_VERSION;
  next.roomFeatures ??= [];
  for (const t of next.tables) {
    t.shape ??= 'round';
    t.turn ??= 0;
  }
  return next;
}

export function addTable(plan, { name, x, y, seats = DEFAULT_SEATS }) {
  const next = copy(plan);
  next.tables.push({ id: newId(), name, x, y, shape: 'round', turn: 0,
    seats: Array.from({ length: seats }, () => ({ guestId: null, backupId: null })) });
  return next;
}

function findTable(plan, tableId) {
  const table = plan.tables.find((t) => t.id === tableId);
  if (!table) throw new Error('No such table');
  return table;
}

export function renameTable(plan, tableId, name) {
  const next = copy(plan);
  const trimmed = name.trim();
  if (!trimmed) throw new Error('A table needs a name');
  findTable(next, tableId).name = trimmed;
  return next;
}

// More seats are added at the end; fewer removes empty seats from the end,
// and refuses while a guest sits in one of them.
export function setSeatCount(plan, tableId, count) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_SEATS) {
    throw new Error(`A table has 1 to ${MAX_SEATS} seats`);
  }
  const next = copy(plan);
  const table = findTable(next, tableId);
  const removed = table.seats.slice(count).filter((s) => s.guestId);
  if (removed.length) {
    const names = removed.map((s) => next.guests.find((g) => g.id === s.guestId)?.name).join(', ');
    throw new Error(`Move ${names} to another seat first`);
  }
  table.seats = table.seats.slice(0, count);
  while (table.seats.length < count) table.seats.push({ guestId: null, backupId: null });
  return next;
}

// Its guests go back to unseated, since seating lives only on seats.
export function deleteTable(plan, tableId) {
  const next = copy(plan);
  findTable(next, tableId);
  next.tables = next.tables.filter((t) => t.id !== tableId);
  return next;
}

// Changing shape never moves a guest: seat 3 stays seat 3, only where it is drawn changes.
export function setShape(plan, tableId, shape) {
  if (!SHAPES.includes(shape)) throw new Error('A table is round, long, square or head');
  const next = copy(plan);
  findTable(next, tableId).shape = shape;
  return next;
}

// Each turn adds 45°; 180° looks the same as 0°, so it wraps round.
export function turnTable(plan, tableId) {
  const next = copy(plan);
  const table = findTable(next, tableId);
  table.turn = ((table.turn ?? 0) + TURN_STEP) % 180;
  return next;
}

// A point turned clockwise on the floor plan (y points down), as SVG rotate() does.
function turned({ x, y }, turn = 0) {
  const a = (turn * Math.PI) / 180;
  return { x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) };
}

function ringRadius(count) {
  return count < 2 ? DEPTH : Math.max(DEPTH, SEAT_GAP / (2 * Math.sin(Math.PI / count)));
}

// The table top's width and height in grid cells (a round one's diameter).
export function tableTop(table) {
  const n = table.seats.length;
  if (table.shape === 'long') return { width: Math.max(3, Math.ceil(n / 2) * SEAT_GAP), height: DEPTH };
  if (table.shape === 'head') return { width: Math.max(3, n * SEAT_GAP), height: DEPTH };
  const side = table.shape === 'square' ? Math.max(3, Math.ceil(n / 4) * SEAT_GAP)
    : 2 * (ringRadius(n) - SEAT_OUT);
  return { width: side, height: side };
}

// Where each seat sits, in grid cells from the table's centre, in seat order.
// Round: evenly round the edge from the top, clockwise. Long: down both long
// sides, facing pairs. Square: one per side in turn, clockwise from the top.
// Head table: along the back side only, facing the room. A turned table's
// seats turn with it, round its centre.
export function seatSpots(table) {
  return unturnedSpots(table).map((s) => turned(s, table.turn));
}

function unturnedSpots(table) {
  const n = table.seats.length;
  const top = tableTop(table);
  const out = top.height / 2 + SEAT_OUT;
  const along = (i, count) => (i - (count - 1) / 2) * SEAT_GAP;
  return table.seats.map((_, i) => {
    if (table.shape === 'long') {
      return { x: along(Math.floor(i / 2), Math.ceil(n / 2)), y: i % 2 ? out : -out };
    }
    if (table.shape === 'head') return { x: along(i, n), y: -out };
    if (table.shape === 'square') {
      const side = i % 4;
      const a = along(Math.floor(i / 4), Math.ceil((n - side) / 4));
      return [{ x: a, y: -out }, { x: out, y: a }, { x: -a, y: out }, { x: -out, y: -a }][side];
    }
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    const r = ringRadius(n);
    return { x: r * Math.cos(angle), y: r * Math.sin(angle) };
  });
}

// A table's footprint with its seats, in grid cells, centred on (x, y).
export function tableSize(table) {
  const { width: w, height: h } = tableTop(table);
  const corners = table.shape === 'round' ? [{ x: w / 2, y: w / 2 }]
    : [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => turned({ x: (a * w) / 2, y: (b * h) / 2 }, table.turn));
  const reach = (k) => Math.max(...corners.map((c) => Math.abs(c[k])),
    ...seatSpots(table).map((s) => Math.abs(s[k]) + SEAT_RADIUS));
  return { width: 2 * reach('x'), height: 2 * reach('y') };
}

// Where "Add table" puts a new table: the first spot, in rows of four, that
// no table's footprint and no room feature touches.
export function nextTableSpot(plan) {
  const fresh = tableSize({ shape: 'round', seats: Array(DEFAULT_SEATS).fill(null) });
  const touches = (x, y, box) => Math.abs(box.x - x) < (box.width + fresh.width) / 2
    && Math.abs(box.y - y) < (box.height + fresh.height) / 2;
  const boxes = [...plan.tables.map((t) => ({ x: t.x, y: t.y, ...tableSize(t) })),
    ...(plan.roomFeatures ?? []).map((f) => ({ ...f, x: f.x + f.width / 2, y: f.y + f.height / 2 }))];
  const near = (x, y) => boxes.some((box) => touches(x, y, box));
  for (let i = 0; ; i++) {
    const x = (i % TABLES_PER_ROW) * TABLE_STEP;
    const y = Math.floor(i / TABLES_PER_ROW) * TABLE_STEP;
    if (!near(x, y)) return { x, y };
  }
}

// A room feature (dance floor, stage, bar…) holds no seats. Its x, y is its
// top left corner and its size is whole grid cells. A new one is a dance
// floor at the left, below every table and room feature.
export function addRoomFeature(plan) {
  const next = copy(plan);
  const bottoms = [...next.tables.map((t) => t.y + tableSize(t).height / 2),
    ...next.roomFeatures.map((f) => f.y + f.height)];
  const y = Math.max(0, Math.ceil(Math.max(0, ...bottoms)) + (bottoms.length ? 1 : 0));
  next.roomFeatures.push({ id: newId(), name: 'Dance floor', x: 0, y, width: 6, height: 4 });
  return next;
}

function findRoomFeature(plan, featureId) {
  const feature = plan.roomFeatures.find((f) => f.id === featureId);
  if (!feature) throw new Error('No such room feature');
  return feature;
}

export function moveRoomFeature(plan, featureId, x, y) {
  const next = copy(plan);
  const feature = findRoomFeature(next, featureId);
  feature.x = Math.max(0, Math.round(x));
  feature.y = Math.max(0, Math.round(y));
  return next;
}

export function editRoomFeature(plan, featureId, { name, width, height }) {
  const ok = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_FEATURE_SIZE;
  if (!ok(width) || !ok(height)) {
    throw new Error(`A room feature is 1 to ${MAX_FEATURE_SIZE} grid cells each way`);
  }
  const next = copy(plan);
  const feature = findRoomFeature(next, featureId);
  feature.name = needName(name, 'room feature');
  feature.width = width;
  feature.height = height;
  return next;
}

export function deleteRoomFeature(plan, featureId) {
  const next = copy(plan);
  findRoomFeature(next, featureId);
  next.roomFeatures = next.roomFeatures.filter((f) => f.id !== featureId);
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
  if (seat.backupId === guestId) seat.backupId = null;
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
  if (seat.backupId === guestId) seat.backupId = null;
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

// What the People panel lists. show: 'unseated' (default), 'all' or
// 'no-rsvp'; categoryId: 'any' (default), 'none' or a category's id.
export function peopleList(plan, { show = 'unseated', categoryId = 'any' }) {
  let guests = show === 'unseated' ? unseatedGuests(plan) : plan.guests;
  if (show === 'no-rsvp') guests = guests.filter((g) => g.rsvp === 'invited');
  if (categoryId === 'none') return guests.filter((g) => g.categoryId === null);
  if (categoryId !== 'any') return guests.filter((g) => g.categoryId === categoryId);
  return guests;
}

export function guestTable(plan, guestId) {
  return findSeat(plan, guestId)?.table ?? null;
}

// A seat's backup guest: who shows in it if its guest says no.
export function setBackup(plan, tableId, seatIndex, backupId) {
  const next = copy(plan);
  const seat = findTable(next, tableId).seats[seatIndex];
  if (!seat) throw new Error('No such seat');
  if (backupId !== null) findGuest(next, backupId);
  if (backupId !== null && backupId === seat.guestId) {
    throw new Error('A guest cannot be the backup for their own seat');
  }
  const elsewhere = next.tables.some((t) => t.seats.some((s) => s !== seat && s.backupId === backupId));
  if (backupId !== null && elsewhere) {
    throw new Error(`${findGuest(next, backupId).name} is already the backup for another seat`);
  }
  seat.backupId = backupId;
  return next;
}

// Who a seat shows: its guest, or, if they said no, its backup guest while
// that backup is unseated and hasn't said no too (so nobody shows twice).
export function shownGuest(plan, seat) {
  const byId = (id) => plan.guests.find((g) => g.id === id);
  const guest = byId(seat.guestId);
  if (!guest || guest.rsvp !== 'no') return guest ?? null;
  const backup = byId(seat.backupId);
  if (backup && backup.rsvp !== 'no' && !findSeat(plan, backup.id)) return backup;
  return guest;
}

// A table is flagged while any of its seated guests has said no.
export function tableFlagged(plan, table) {
  return table.seats.some((s) => plan.guests.find((g) => g.id === s.guestId)?.rsvp === 'no');
}

// Who can be picked as a seat's backup guest: its current one, plus anyone
// unseated who hasn't said no and backs up no other seat.
export function backupChoices(plan, tableId, seatIndex) {
  const seat = findTable(plan, tableId).seats[seatIndex];
  const taken = new Set(plan.tables.flatMap((t) => t.seats.map((s) => s.backupId)));
  return plan.guests.filter((g) => g.id === seat.backupId
    || (unseatedGuests(plan).includes(g) && g.rsvp !== 'no' && !taken.has(g.id)));
}

// Confirmed = seats showing a guest who said yes; invited = seats showing anyone.
export function tableCounts(plan, table) {
  const shown = table.seats.map((s) => shownGuest(plan, s)).filter(Boolean);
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
  return upgradePlan(file.plan);
}

// "Restore previous plan": the previous plan comes back, and the plan it
// replaces is kept as the previous one, so a second restore undoes the first.
export function restorePrevious(plan, previous) {
  if (!previous) throw new Error('No previous plan to restore');
  return { plan: copy(previous), previous: copy(plan) };
}

// One line about a guest, for the hover or press-and-hold tip.
export function guestSummary(plan, guestId) {
  const guest = plan.guests.find((g) => g.id === guestId);
  if (!guest) return '';
  const category = plan.categories.find((c) => c.id === guest.categoryId)?.name ?? 'Uncategorised';
  const rsvp = guest.rsvp === 'invited' ? 'no RSVP yet' : `RSVP ${guest.rsvp}`;
  return `${guest.name} · ${category} · ${rsvp}`;
}

// --- merging the two phones' edits (live sync, scope #22) -------------------

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Three-way merge of one value: a change on one side wins; a different
// change on both keeps theirs and reports a clash.
function pick(base, mine, theirs) {
  if (same(mine, theirs) || same(mine, base)) return { value: theirs, clash: false };
  if (same(theirs, base)) return { value: mine, clash: false };
  return { value: theirs, clash: true };
}

// Field by field, so one phone's rename and the other's RSVP both survive.
// Fields from a later app version merge the same way.
function mergeFields(base, mine, theirs, skip = []) {
  const out = {};
  let clash = false;
  for (const key of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    if (skip.includes(key)) continue;
    const got = pick(base?.[key], mine[key], theirs[key]);
    if (got.value !== undefined) out[key] = structuredClone(got.value);
    clash ||= got.clash;
  }
  return { value: out, clash };
}

// Seats merge index by index and field by field. The table keeps the seat
// count one phone changed, but never drops a seat someone sits in.
function mergeSeats(base, mine, theirs) {
  const empty = { guestId: null, backupId: null };
  const length = pick(base?.length, mine.length, theirs.length).value;
  const seats = [];
  let clash = false;
  for (let i = 0; i < Math.max(mine.length, theirs.length); i++) {
    const got = mergeFields(base?.[i] ?? empty, mine[i] ?? empty, theirs[i] ?? empty);
    seats.push(got.value);
    clash ||= got.clash;
  }
  let keep = length ?? seats.length;
  seats.forEach((s, i) => { if (s.guestId || s.backupId) keep = Math.max(keep, i + 1); });
  return { value: seats.slice(0, keep), clash };
}

// Guests, Tables or Categories by id: theirs in their order, then the ones
// only this phone added. A delete on either phone beats an edit on the
// other; the edit is reported as a clash.
function mergeList(base, mine, theirs, mergeOne, clashes) {
  const byId = (list) => new Map((list ?? []).map((x) => [x.id, x]));
  const [b, m] = [byId(base), byId(mine)];
  const theirIds = new Set(theirs.map((x) => x.id));
  const out = [];
  for (const t of theirs) {
    const mi = m.get(t.id);
    const bi = b.get(t.id);
    if (!mi && !bi) out.push(structuredClone(t));
    else if (!mi) { if (!same(bi, t)) clashes.add(t.name); } else {
      const got = mergeOne(bi, mi, t);
      out.push(got.value);
      if (got.clash) clashes.add(got.value.name);
    }
  }
  for (const mi of mine) {
    if (theirIds.has(mi.id)) continue;
    const bi = b.get(mi.id);
    if (!bi) out.push(structuredClone(mi));
    else if (!same(bi, mi)) clashes.add(mi.name);
  }
  return out;
}

function mergeTable(base, mine, theirs) {
  const fields = mergeFields(base, mine, theirs, ['seats']);
  const seats = mergeSeats(base?.seats, mine.seats, theirs.seats);
  return { value: { ...fields.value, seats: seats.value }, clash: fields.clash || seats.clash };
}

// Where a seat holds `field` = guestId, as "tableId:index" keys.
function seatKeys(plan, field, guestId) {
  return plan.tables.flatMap((t) => t.seats.map((s, i) => (s[field] === guestId ? `${t.id}:${i}` : null)))
    .filter(Boolean);
}

// A Guest left in two Seats (or backing up two) keeps the one theirs has.
function oneSeatEach(plan, theirs, field, clashes) {
  const seen = new Map();
  for (const t of plan.tables) {
    t.seats.forEach((s, i) => {
      if (s[field]) seen.set(s[field], [...(seen.get(s[field]) ?? []), [t, i]]);
    });
  }
  for (const [guestId, places] of seen) {
    if (places.length < 2) continue;
    const theirsAt = new Set(seatKeys(theirs, field, guestId));
    const keep = places.find(([t, i]) => theirsAt.has(`${t.id}:${i}`)) ?? places[0];
    for (const place of places) if (place !== keep) place[0].seats[place[1]][field] = null;
    clashes.add(plan.guests.find((g) => g.id === guestId).name);
  }
}

// mergePlans(base, mine, theirs): base is the plan both phones last agreed
// on (null if unknown), mine is this phone's, theirs is already on the
// server. Returns the merged plan and the names of what both changed, where
// theirs was kept. Then the plan's rules are put back: one Seat per Guest,
// one Seat per Backup guest, nobody backs up their own Seat, and nothing
// points at a deleted Guest or Category.
export function mergePlans(base, mine, theirs) {
  const clashes = new Set();
  // Every list of things with ids (guests, tables, categories, and any a
  // later version adds, such as room features) merges by id.
  const byIds = (list) => Array.isArray(list) && list.every((x) => x && typeof x.id === 'string');
  const lists = Object.keys(theirs).filter((k) => byIds(theirs[k]) && byIds(mine[k] ?? []));
  const plan = mergeFields(base, mine, theirs, lists).value;
  plan.updatedAt = [mine.updatedAt, theirs.updatedAt].sort().at(-1) ?? null;
  for (const k of lists) {
    plan[k] = mergeList(base?.[k], mine[k] ?? [], theirs[k], k === 'tables' ? mergeTable : mergeFields, clashes);
  }

  const guests = new Set(plan.guests.map((g) => g.id));
  const categories = new Set(plan.categories.map((c) => c.id));
  for (const g of plan.guests) if (g.categoryId && !categories.has(g.categoryId)) g.categoryId = null;
  for (const s of plan.tables.flatMap((t) => t.seats)) {
    if (s.guestId && !guests.has(s.guestId)) s.guestId = null;
    if (s.backupId && !guests.has(s.backupId)) s.backupId = null;
  }
  oneSeatEach(plan, theirs, 'guestId', clashes);
  oneSeatEach(plan, theirs, 'backupId', clashes);
  for (const s of plan.tables.flatMap((t) => t.seats)) if (s.backupId === s.guestId) s.backupId = null;
  return { plan, clashes: [...clashes] };
}
