// The app page: draws the plan, handles drag and sheets, autosaves.
// It holds no rules of its own; it asks plan.js.
import {
  emptyPlan, addCategory, addTable, seatGuest, tableCounts,
  unseatedGuests, toPlanFile, fromPlanFile, seatAt, unseatGuest, moveTable, guestColour,
  renameTable, setSeatCount, deleteTable, nextTableSpot, TABLE_STEP,
  addGuest, renameGuest, setCategory, setRsvp, deleteGuest, renameCategory, recolourCategory,
  deleteCategory, peopleList, guestTable, shownGuest, tableFlagged, backupChoices, setBackup,
  restorePrevious, pasteIntoCategory, upgradePlan, mergePlans, guestSummary, setShape, seatSpots,
  tableTop, tableSize, turnTable,
  addRoomFeature, moveRoomFeature, editRoomFeature, deleteRoomFeature,
  SEAT_RADIUS,
} from './plan.js';
import {
  newSyncId, newSyncKey, syncLink, parseSyncLink, syncNow, stopSharing, syncStatus, watchPlan,
} from './sync.js';

const PLAN_KEY = 'wp.plan';
const PREVIOUS_KEY = 'wp.previous';
// Where the app lives since #24 (the Cloudflare Worker). The old copy on
// GitHub Pages points here; sync can't work there.
const APP_HOME = 'https://wedding-planner.weddingplannerjs.workers.dev/';
const ON_PAGES = location.hostname.endsWith('.github.io');
const SYNC_KEY = 'wp.sync'; // { id, key, rev, base, dirty, waiting, syncedAt } while sync is on
const COLOURS = ['#c0392b', '#2471a3', '#229954', '#b9770e', '#7d3c98', '#17a589'];
const SVG = 'http://www.w3.org/2000/svg';

const $ = (id) => document.getElementById(id);
let plan = load();
let pendingFile = null;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(PLAN_KEY));
    return saved ? upgradePlan(saved) : emptyPlan();
  } catch {
    return emptyPlan();
  }
}

function change(next) {
  next.updatedAt = new Date().toISOString();
  show(next);
  if (sync) {
    saveSync({ ...sync, dirty: true, waiting: (sync.waiting ?? 0) + 1 });
    syncFailed = {};
    syncSoon();
  }
}

// Saves and draws a plan without counting it as a change to sync.
function show(next) {
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(next));
  } catch {
    say('Could not save on this phone. Share the plan to keep a copy.');
  }
  plan = next;
  render();
}

function say(text) {
  const el = $('message');
  el.textContent = text;
  el.hidden = !text;
}

// --- drawing -------------------------------------------------------------

const CELL = 2; // floor plan units per grid cell
const PAD = 9; // room around a table's centre for its seats and names
const MIN_COLUMNS = 4; // the floor plan is never narrower than a row of tables
const EDGE = 0.4; // floor plan units kept clear round the outermost seats, for their outline
const guestName = (id) => plan.guests.find((g) => g.id === id)?.name;

function svg(tag, attrs = {}) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

// The viewBox grows to fit every table with its seats and every room
// feature, so all stay on screen.
function fitFloor(floor) {
  const span = (TABLE_STEP * CELL) * (MIN_COLUMNS - 1) + 2 * PAD;
  const box = (x, y, width, height) => ({ left: x * CELL + PAD - EDGE, top: y * CELL + PAD - EDGE,
    right: (x + width) * CELL + PAD + EDGE, bottom: (y + height) * CELL + PAD + EDGE });
  const edges = [...plan.tables.map((t) => {
    const { width, height } = tableSize(t);
    const names = 2.5;
    return box(t.x - width / 2 - names, t.y - height / 2 - names,
      width + 2 * names, height + 2 * names);
  }), ...plan.roomFeatures.map((f) => box(f.x, f.y, f.width, f.height))];
  const x0 = Math.min(0, ...edges.map((e) => e.left));
  const y0 = Math.min(0, ...edges.map((e) => e.top));
  const x1 = Math.max(span, ...edges.map((e) => e.right));
  const y1 = Math.max(span, ...edges.map((e) => e.bottom));
  floor.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
}

// A round table is a circle; the other shapes are rectangles, turned with
// the table. Only the outline turns (its seats come from seatSpots already
// turned), so the name and counts stay upright.
function tableOutline(table) {
  const { width, height } = tableTop(table);
  if (table.shape === 'round') return svg('circle', { r: (width / 2) * CELL, class: 'table' });
  return svg('rect', { x: (-width / 2) * CELL, y: (-height / 2) * CELL, width: width * CELL,
    height: height * CELL, rx: 0.3, class: 'table', transform: `rotate(${table.turn})` });
}

// A guest's name just outside their seat, reading away from the table.
function seatName(name, spot) {
  const angle = Math.atan2(spot.y, spot.x);
  const cos = Math.cos(angle);
  const text = svg('text', {
    x: (spot.x * CELL + cos).toFixed(2), y: (spot.y * CELL + Math.sin(angle) + 0.25).toFixed(2),
    // A class, not style.textAnchor: WebKit ignores that property (#floor text sets middle).
    class: `name ${cos > 0.3 ? 'start' : cos < -0.3 ? 'end' : 'middle'}`,
  });
  text.textContent = name.length > 9 ? `${name.slice(0, 8)}…` : name;
  return text;
}

function render() {
  const floor = $('floor');
  floor.replaceChildren();
  fitFloor(floor);
  for (const feature of plan.roomFeatures) { // drawn first, so behind the tables
    const g = svg('g', { transform: `translate(${feature.x * CELL + PAD} ${feature.y * CELL + PAD})` });
    g.dataset.featureId = feature.id;
    g.setAttribute('tabindex', '0');
    g.append(svg('rect', { width: feature.width * CELL, height: feature.height * CELL, rx: 0.4, class: 'feature' }));
    const label = svg('text', { x: (feature.width * CELL) / 2, y: (feature.height * CELL) / 2 + 0.4 });
    label.textContent = feature.name;
    g.append(label);
    floor.append(g);
  }
  for (const table of plan.tables) {
    const { confirmed, invited, seats } = tableCounts(plan, table);
    const g = svg('g', { transform: `translate(${table.x * CELL + PAD} ${table.y * CELL + PAD})` });
    g.dataset.tableId = table.id;
    g.dataset.shape = table.shape;
    g.dataset.turn = table.turn;
    g.setAttribute('tabindex', '0');
    g.append(tableOutline(table));
    const spots = seatSpots(table);
    for (const [text, dy] of [[table.name, -0.3], [`${confirmed}/${seats} · ${invited}/${seats}`, 1.3]]) {
      const label = svg('text', { y: dy });
      label.textContent = text;
      g.append(label);
    }
    if (tableFlagged(plan, table)) g.dataset.flagged = 'true';
    table.seats.forEach((seat, i) => {
      const name = guestName(seat.guestId);
      const shown = shownGuest(plan, seat);
      let label = name || 'empty';
      let state = name ? 'taken' : '';
      if (shown && shown.id !== seat.guestId) {
        label = `${shown.name} (backup for ${name})`;
        state = 'taken backup';
      } else if (shown?.rsvp === 'no') {
        label = `${name} (said no)`;
        state = 'taken declined';
      }
      const dot = svg('circle', {
        cx: (spots[i].x * CELL).toFixed(2), cy: (spots[i].y * CELL).toFixed(2), r: SEAT_RADIUS * CELL,
        class: `seat ${state}`.trim(), 'aria-label': `Seat ${i + 1}: ${label}`,
      });
      dot.dataset.seatIndex = i;
      if (name) dot.dataset.guestId = seat.guestId;
      if (shown) dot.dataset.shownId = shown.id;
      const colour = shown && guestColour(plan, shown.id);
      if (colour) dot.style.fill = colour;
      g.append(dot);
      if (shown) g.append(seatName(shown.name, spots[i]));
    });
    floor.append(g);
  }

  renderPeople();
}

// What the People panel is showing; not saved, it starts at Unseated.
const filter = { show: 'unseated', categoryId: 'any' };

function option(value, label) {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = label;
  return o;
}

function renderPeople() {
  const unseated = unseatedGuests(plan).length;
  $('people-count').textContent = `${unseated} unseated of ${plan.guests.length}`;
  const select = $('filter-category');
  if (filter.categoryId !== 'any' && filter.categoryId !== 'none'
    && !plan.categories.some((c) => c.id === filter.categoryId)) filter.categoryId = 'any';
  select.replaceChildren(option('any', 'All categories'), option('none', 'Uncategorised'),
    ...plan.categories.map((c) => option(c.id, c.name)));
  select.value = filter.categoryId;
  $('category-names').replaceChildren(...plan.categories.map((c) => option(c.name, c.name)));

  const list = $('unseated');
  list.replaceChildren();
  for (const guest of peopleList(plan, filter)) {
    const li = document.createElement('li');
    li.textContent = guest.name;
    li.dataset.guestId = guest.id;
    li.tabIndex = 0;
    const colour = guestColour(plan, guest.id);
    if (colour) li.style.borderColor = colour;
    if (guest.rsvp !== 'invited') li.dataset.rsvp = guest.rsvp;
    list.append(li);
  }
}

$('filter-show').addEventListener('change', (e) => { filter.show = e.target.value; renderPeople(); });
$('filter-category').addEventListener('change', (e) => { filter.categoryId = e.target.value; renderPeople(); });

// --- drag (Pointer Events, see ADR 0003) ----------------------------------

// While a drag is under way, iOS must not also scroll or zoom the page.
let dragging = false;
document.addEventListener('touchmove', (e) => { if (dragging) e.preventDefault(); }, { passive: false });

// Follows one finger from press to lift. A press that barely moves is a tap.
// Name chips allow vertical panning (touch-action: pan-y), so moving a finger
// up or down the People panel scrolls it and the browser cancels the drag;
// moving sideways pulls the name out towards the floor plan.
function track(event, { onMove, onDrop, onTap, onHold, sideways = false }) {
  const el = event.currentTarget;
  const x0 = event.clientX;
  const y0 = event.clientY;
  let moved = false;
  let held = false;
  if (event.pointerType === 'mouse') event.preventDefault(); // no text selection
  // Press and hold (a finger that stays still) shows the tip instead of a tap.
  const holdTimer = onHold && event.pointerType !== 'mouse'
    ? setTimeout(() => { held = true; onHold(); }, 500) : null;
  el.setPointerCapture(event.pointerId);
  const move = (e) => {
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
    clearTimeout(holdTimer);
    if (held) return undefined;
    if (!moved && sideways && e.pointerType !== 'mouse'
      && Math.abs(e.clientY - y0) > Math.abs(e.clientX - x0)) return stop(); // a scroll
    moved = true;
    dragging = true;
    onMove(e, e.clientX - x0, e.clientY - y0);
  };
  const stop = () => {
    clearTimeout(holdTimer);
    dragging = false;
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', end);
    el.removeEventListener('pointercancel', end);
    if (el.hasPointerCapture(event.pointerId)) el.releasePointerCapture(event.pointerId);
  };
  const end = (e) => {
    stop();
    if (held) return hideTip();
    if (e.type !== 'pointerup') return onDrop(null);
    if (!moved) return onTap?.();
    return onDrop(e, e.clientX - x0, e.clientY - y0);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}

function attempt(fn) {
  try {
    change(fn());
    say('');
  } catch (err) {
    say(err.message);
  }
}

// Drag a guest (from the panel or from a seat) and drop them somewhere.
function dragGuest(event, guestId, fromSeat) {
  let ghost = null;
  track(event, {
    sideways: event.currentTarget.id === 'unseated',
    onHold: () => showTip(guestId, event.clientX, event.clientY),
    onTap: () => openGuestSheet(guestId),
    onMove(e) {
      if (!ghost) {
        ghost = document.createElement('div');
        ghost.className = 'ghost';
        ghost.textContent = guestName(guestId);
        const colour = guestColour(plan, guestId);
        if (colour) ghost.style.borderColor = colour;
        document.body.append(ghost);
      }
      ghost.style.left = `${e.clientX}px`;
      ghost.style.top = `${e.clientY}px`;
    },
    onDrop(e) {
      ghost?.remove();
      if (!e) return;
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const seatEl = under?.closest('[data-seat-index]');
      const tableEl = under?.closest('[data-table-id]');
      if (seatEl) {
        attempt(() => seatAt(plan, guestId, tableEl.dataset.tableId, Number(seatEl.dataset.seatIndex)));
      } else if (tableEl) {
        attempt(() => seatGuest(plan, guestId, tableEl.dataset.tableId));
      } else if (fromSeat) {
        attempt(() => unseatGuest(plan, guestId));
      }
    },
  });
}

// Drag a table: it follows the finger, then snaps to the grid.
function dragTable(event, tableEl) {
  const table = plan.tables.find((t) => t.id === tableEl.dataset.tableId);
  const scale = 1 / $('floor').getScreenCTM().a; // screen px to floor units
  const base = [table.x * CELL + PAD, table.y * CELL + PAD];
  track(event, {
    onMove(e, dx, dy) {
      tableEl.setAttribute('transform', `translate(${base[0] + dx * scale} ${base[1] + dy * scale})`);
    },
    onTap: () => openTableSheet(table.id),
    onDrop(e, dx, dy) {
      if (!e) return render();
      return attempt(() => moveTable(plan, table.id, table.x + (dx * scale) / CELL,
        table.y + (dy * scale) / CELL));
    },
  });
}

// Drag a room feature the same way: it follows the finger, then snaps.
function dragFeature(event, featureEl) {
  const feature = plan.roomFeatures.find((f) => f.id === featureEl.dataset.featureId);
  const scale = 1 / $('floor').getScreenCTM().a;
  const base = [feature.x * CELL + PAD, feature.y * CELL + PAD];
  track(event, {
    onMove(e, dx, dy) {
      featureEl.setAttribute('transform', `translate(${base[0] + dx * scale} ${base[1] + dy * scale})`);
    },
    onTap: () => openFeatureSheet(feature.id),
    onDrop(e, dx, dy) {
      if (!e) return render();
      return attempt(() => moveRoomFeature(plan, feature.id, feature.x + (dx * scale) / CELL,
        feature.y + (dy * scale) / CELL));
    },
  });
}

$('unseated').addEventListener('pointerdown', (event) => {
  const chip = event.target.closest('li[data-guest-id]');
  if (chip) dragGuest(event, chip.dataset.guestId, Boolean(guestTable(plan, chip.dataset.guestId)));
});

$('floor').addEventListener('pointerdown', (event) => {
  const seatEl = event.target.closest('[data-seat-index]');
  const tableEl = event.target.closest('[data-table-id]');
  const featureEl = event.target.closest('[data-feature-id]');
  if (seatEl?.dataset.guestId) dragGuest(event, seatEl.dataset.guestId, true);
  else if (tableEl) dragTable(event, tableEl);
  else if (featureEl) dragFeature(event, featureEl);
});

// --- sheets and buttons --------------------------------------------------

$('paste-open').addEventListener('click', () => { $('paste-sheet').hidden = false; });
$('paste-cancel').addEventListener('click', () => { $('paste-sheet').hidden = true; });
$('paste-sheet').addEventListener('submit', (event) => {
  event.preventDefault();
  change(pasteIntoCategory(plan, $('paste-names').value, $('paste-category').value, COLOURS));
  event.target.reset();
  $('paste-sheet').hidden = true;
});

$('add-table').addEventListener('click', () => {
  change(addTable(plan, { name: `Table ${plan.tables.length + 1}`, ...nextTableSpot(plan) }));
  openTableSheet(plan.tables.at(-1).id);
  $('table-name').focus();
  $('table-name').select();
});

// --- Edit table sheet ------------------------------------------------------

let editingTable = null;

function openTableSheet(tableId) {
  const table = plan.tables.find((t) => t.id === tableId);
  editingTable = tableId;
  $('table-name').value = table.name;
  $('table-seats').value = table.seats.length;
  for (const radio of document.querySelectorAll('input[name=shape]')) radio.checked = radio.value === table.shape;
  showTurn(table);
  renderSeatList(tableId);
  $('table-sheet').hidden = false;
}

// Who sits where, with a Backup guest picker per seat.
function renderSeatList(tableId) {
  const table = plan.tables.find((t) => t.id === tableId);
  const list = $('table-seat-list');
  list.replaceChildren();
  table.seats.forEach((seat, i) => {
    const li = document.createElement('li');
    const who = document.createElement('span');
    const name = guestName(seat.guestId);
    const rsvp = plan.guests.find((g) => g.id === seat.guestId)?.rsvp;
    who.textContent = `Seat ${i + 1}: ${name || 'empty'}${rsvp === 'no' ? ' (said no)' : ''}`;
    const backup = document.createElement('select');
    backup.setAttribute('aria-label', `Backup for seat ${i + 1}`);
    backup.replaceChildren(option('', 'No backup'),
      ...backupChoices(plan, tableId, i).map((g) => option(g.id, g.name)));
    backup.value = seat.backupId ?? '';
    backup.disabled = !name;
    backup.addEventListener('change', () => {
      attempt(() => setBackup(plan, tableId, i, backup.value || null));
      renderSeatList(tableId); // other seats' choices change too
    });
    li.append(who, backup);
    list.append(li);
  });
}

$('table-sheet').addEventListener('submit', (event) => {
  event.preventDefault();
  $('table-sheet').hidden = true;
  const shape = document.querySelector('input[name=shape]:checked').value;
  attempt(() => setShape(setSeatCount(renameTable(plan, editingTable, $('table-name').value),
    editingTable, Number($('table-seats').value)), editingTable, shape));
});
function showTurn(table) {
  $('table-turn').textContent = `Turn ↻ (now ${table.turn}°)`;
}
$('table-turn').addEventListener('click', () => {
  attempt(() => turnTable(plan, editingTable));
  showTurn(plan.tables.find((t) => t.id === editingTable));
});
$('table-delete').addEventListener('click', () => {
  $('table-sheet').hidden = true;
  attempt(() => deleteTable(plan, editingTable));
});

// --- Room feature sheet ----------------------------------------------------

let editingFeature = null;

function openFeatureSheet(featureId) {
  const feature = plan.roomFeatures.find((f) => f.id === featureId);
  editingFeature = featureId;
  $('feature-name').value = feature.name;
  $('feature-width').value = feature.width;
  $('feature-height').value = feature.height;
  $('feature-sheet').hidden = false;
}

$('feature-add').addEventListener('click', () => {
  closeMenu();
  change(addRoomFeature(plan));
  openFeatureSheet(plan.roomFeatures.at(-1).id);
});
$('feature-sheet').addEventListener('submit', (event) => {
  event.preventDefault();
  $('feature-sheet').hidden = true;
  attempt(() => editRoomFeature(plan, editingFeature, { name: $('feature-name').value,
    width: Number($('feature-width').value), height: Number($('feature-height').value) }));
});
$('feature-delete').addEventListener('click', () => {
  $('feature-sheet').hidden = true;
  attempt(() => deleteRoomFeature(plan, editingFeature));
});

// --- Guest sheet -----------------------------------------------------------

let editingGuest = null; // null while adding a new guest

function openGuestSheet(guestId) {
  editingGuest = guestId;
  const guest = plan.guests.find((g) => g.id === guestId);
  $('guest-title').textContent = guest ? 'Guest' : 'New guest';
  $('guest-name').value = guest?.name ?? '';
  $('guest-category').replaceChildren(option('', 'Uncategorised'),
    ...plan.categories.map((c) => option(c.id, c.name)));
  $('guest-category').value = guest?.categoryId ?? (['any', 'none'].includes(filter.categoryId) ? '' : filter.categoryId);
  for (const radio of document.querySelectorAll('input[name=rsvp]')) {
    radio.checked = radio.value === (guest?.rsvp ?? 'invited');
  }
  $('guest-table').replaceChildren(option('', 'Unseated'),
    ...plan.tables.map((t) => option(t.id, t.name)));
  $('guest-table').value = (guest && guestTable(plan, guest.id)?.id) ?? '';
  $('guest-delete').hidden = !guest;
  $('guest-sheet').hidden = false;
  if (!guest) $('guest-name').focus();
}

$('guest-new').addEventListener('click', () => openGuestSheet(null));
$('guest-cancel').addEventListener('click', () => { $('guest-sheet').hidden = true; });
$('guest-sheet').addEventListener('submit', (event) => {
  event.preventDefault();
  $('guest-sheet').hidden = true;
  const name = $('guest-name').value;
  const categoryId = $('guest-category').value || null;
  const rsvp = document.querySelector('input[name=rsvp]:checked').value;
  attempt(() => {
    let next = plan;
    let id = editingGuest;
    if (id) {
      next = renameGuest(next, id, name);
    } else {
      next = addGuest(next, { name, categoryId });
      id = next.guests.at(-1).id;
    }
    next = setRsvp(setCategory(next, id, categoryId), id, rsvp);
    const tableId = $('guest-table').value;
    if (tableId === (guestTable(next, id)?.id ?? '')) return next;
    return tableId ? seatGuest(next, id, tableId) : unseatGuest(next, id);
  });
});
$('guest-delete').addEventListener('click', () => {
  $('guest-sheet').hidden = true;
  attempt(() => deleteGuest(plan, editingGuest));
});

// --- Categories sheet ------------------------------------------------------

function renderCategories() {
  const list = $('category-list');
  list.replaceChildren();
  for (const category of plan.categories) {
    const li = document.createElement('li');
    const name = document.createElement('input');
    name.value = category.name;
    name.setAttribute('aria-label', 'Category name');
    name.addEventListener('change', () => {
      attempt(() => renameCategory(plan, category.id, name.value));
      renderCategories();
    });
    const colour = document.createElement('input');
    colour.type = 'color';
    colour.value = category.colour;
    colour.setAttribute('aria-label', `Colour of ${category.name}`);
    colour.addEventListener('change', () => attempt(() => recolourCategory(plan, category.id, colour.value)));
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = 'Delete';
    del.className = 'danger';
    del.setAttribute('aria-label', `Delete ${category.name}`);
    del.addEventListener('click', () => {
      attempt(() => deleteCategory(plan, category.id));
      renderCategories();
    });
    li.append(colour, name, del);
    list.append(li);
  }
}

$('categories-open').addEventListener('click', () => {
  closeMenu();
  renderCategories();
  $('categories-sheet').hidden = false;
});
$('category-add').addEventListener('click', () => {
  const name = $('category-new').value;
  attempt(() => addCategory(plan, { name, colour: COLOURS[plan.categories.length % COLOURS.length] }));
  $('category-new').value = '';
  renderCategories();
});
$('categories-sheet').addEventListener('submit', (event) => {
  event.preventDefault();
  $('categories-sheet').hidden = true;
});

// --- menu and panel --------------------------------------------------------

function closeMenu() {
  $('menu').hidden = true;
  $('menu-open').setAttribute('aria-expanded', 'false');
}
function lastShared() {
  if (!plan.lastExportedAt) return 'Never shared. Share the plan to keep a copy.';
  const when = new Date(plan.lastExportedAt);
  if (when.toDateString() === new Date().toDateString()) return 'Last shared today';
  return `Last shared ${when.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
}

$('menu-open').addEventListener('click', () => {
  const open = $('menu').hidden;
  $('last-shared').textContent = lastShared();
  $('restore').hidden = !localStorage.getItem(PREVIOUS_KEY);
  showSyncStatus();
  $('menu').hidden = !open;
  $('menu-open').setAttribute('aria-expanded', String(open));
});
$('people-toggle').addEventListener('click', () => {
  const show = $('people').hidden;
  $('people').hidden = !show;
  $('people-toggle').setAttribute('aria-expanded', String(show));
  $('people-toggle').setAttribute('aria-label', show ? 'Hide people' : 'Show people');
});

$('share').addEventListener('click', async () => {
  closeMenu();
  const now = new Date();
  const text = toPlanFile(plan, now.toISOString());
  const name = `seating-plan-${now.toISOString().slice(0, 10)}.json`;
  const file = new File([text], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Seating plan' });
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    }
    change({ ...plan, lastExportedAt: now.toISOString() });
  } catch (err) {
    if (err.name !== 'AbortError') say(`Could not share: ${err.message}`);
  }
});

$('open-file').addEventListener('change', async (event) => {
  closeMenu();
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  try {
    pendingFile = fromPlanFile(await file.text());
    say('');
    $('replace-sheet').hidden = false;
  } catch (err) {
    say(err.message);
  }
});
$('restore').addEventListener('click', () => {
  closeMenu();
  attempt(() => {
    const swapped = restorePrevious(plan, upgradePlan(JSON.parse(localStorage.getItem(PREVIOUS_KEY))));
    localStorage.setItem(PREVIOUS_KEY, JSON.stringify(swapped.previous));
    return swapped.plan;
  });
});
$('replace-cancel').addEventListener('click', () => {
  pendingFile = null;
  $('replace-sheet').hidden = true;
});
$('replace-ok').addEventListener('click', () => {
  localStorage.setItem(PREVIOUS_KEY, JSON.stringify(plan));
  change(pendingFile);
  pendingFile = null;
  $('replace-sheet').hidden = true;
});

// --- tip: a guest's category on hover (mouse) or press and hold (finger) ---

function showTip(guestId, x, y) {
  const tip = $('tip');
  tip.textContent = guestSummary(plan, guestId);
  tip.hidden = false;
  tip.style.left = `${Math.min(x, window.innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${Math.max(8, y - tip.offsetHeight - 16)}px`;
}
function hideTip() { $('tip').hidden = true; }

document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse' || dragging) return;
  const el = e.target.closest?.('li[data-guest-id], [data-seat-index][data-shown-id]');
  if (el) showTip(el.dataset.shownId || el.dataset.guestId, e.clientX, e.clientY);
  else hideTip();
});

// --- zoom ------------------------------------------------------------------

const ZOOMS = [1, 1.5, 2.25, 3.4];
const ZOOM_KEY = 'wp.zoom';
let zoom = Math.max(0, ZOOMS.indexOf(Number(localStorage.getItem(ZOOM_KEY))));

function applyZoom() {
  const size = `${ZOOMS[zoom] * 100}%`;
  $('floor').style.width = size;
  $('floor').style.height = size;
  $('zoom-out').disabled = zoom === 0;
  $('zoom-in').disabled = zoom === ZOOMS.length - 1;
  localStorage.setItem(ZOOM_KEY, String(ZOOMS[zoom]));
}
$('zoom-in').addEventListener('click', () => { zoom = Math.min(zoom + 1, ZOOMS.length - 1); applyZoom(); });
$('zoom-out').addEventListener('click', () => { zoom = Math.max(zoom - 1, 0); applyZoom(); });
applyZoom();

// --- keyboard (Mac and PC) ----------------------------------------------------

// Enter or Space opens what a tap opens; Escape closes sheets and the menu.
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    for (const sheet of document.querySelectorAll('.sheet')) sheet.hidden = true;
    closeMenu();
    return;
  }
  if (event.key !== 'Enter' && event.key !== ' ') return;
  const target = event.target;
  if (target.matches?.('li[data-guest-id]')) {
    event.preventDefault();
    openGuestSheet(target.dataset.guestId);
  } else if (target.matches?.('g[data-table-id]')) {
    event.preventDefault();
    openTableSheet(target.dataset.tableId);
  } else if (target.matches?.('g[data-feature-id]')) {
    event.preventDefault();
    openFeatureSheet(target.dataset.featureId);
  }
});

// --- live sync (ADR 0004) -------------------------------------------------------

let sync = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null');
let syncing = null;
let syncTimer = null;
let syncFailed = {}; // { offline } or { error } from the last round
let syncAgain = false; // asked for while a round was out
let live = null; // the open socket that hears new revisions (#25)
let liveTimer = null;
let liveDelay = 1000;

// While the app is open and synced, listen for the other phone's pushes.
// A dropped socket retries, waiting longer each time, up to a minute.
function watchLive() {
  if (!sync || ON_PAGES || live || document.visibilityState !== 'visible') return;
  const { id } = sync;
  clearTimeout(liveTimer);
  live = watchPlan({ pageUrl: location.href, id,
    onRev: (rev) => {
      liveDelay = 1000;
      if (sync?.id === id && rev !== sync.rev) runSync();
    },
    onClose: () => {
      live = null;
      liveTimer = setTimeout(watchLive, liveDelay);
      liveDelay = Math.min(liveDelay * 2, 60_000);
    } });
}

function stopLive() {
  clearTimeout(liveTimer);
  live?.close();
  live = null;
}

function saveSync(next) {
  sync = next;
  if (next) localStorage.setItem(SYNC_KEY, JSON.stringify(next));
  else localStorage.removeItem(SYNC_KEY);
}

function syncSoon() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(runSync, 300);
}

// One round at a time; a change made during a round starts another after it.
async function runSync() {
  if (syncing) syncAgain = true;
  if (!sync || syncing) return syncing;
  const sent = plan;
  const { id, key, rev, dirty, base = null, waiting = 0 } = sync;
  syncing = syncNow({ id, key, rev, dirty, plan: sent, base })
    .then((out) => {
      if (!sync || sync.id !== id) return;
      const changedSince = plan !== sent;
      if (out.previous) localStorage.setItem(PREVIOUS_KEY, JSON.stringify(out.previous));
      if (out.clashes.length) {
        say(`Your partner also changed ${listNames(out.clashes)}; their change was kept. `
          + 'Your plan from before is the previous plan in the menu.');
      }
      // Edits made while the round was out are merged onto what came back.
      if (out.plan) show(changedSince ? mergePlans(sent, plan, out.plan).plan : out.plan);
      // Changes are no longer waiting once pushed; a merge still to push keeps them.
      saveSync({ ...sync, rev: out.rev, base: out.base, dirty: out.dirty || changedSince,
        waiting: out.dirty ? sync.waiting : sync.waiting - waiting, syncedAt: new Date().toISOString() });
      syncFailed = {};
    })
    .catch((err) => { syncFailed = err.offline ? { offline: true } : { error: err.message }; })
    .finally(() => {
      syncing = null;
      showSyncStatus();
      if (sync?.dirty || syncAgain) syncSoon();
      syncAgain = false;
    });
  return syncing;
}

function listNames(names) {
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function showSyncStatus() {
  $('sync-join').hidden = ON_PAGES;
  $('sync-on').hidden = Boolean(sync) || ON_PAGES;
  for (const id of ['sync-show', 'sync-new', 'sync-stop', 'sync-status']) $(id).hidden = !sync;
  if (sync) $('sync-status').textContent = syncStatus({ ...sync, ...syncFailed });
}

function openSyncSheet() {
  $('sync-link').value = syncLink(location.href, sync.id, sync.key);
  $('sync-sheet').hidden = false;
}

$('sync-on').addEventListener('click', async () => {
  closeMenu();
  saveSync({ id: newSyncId(), key: newSyncKey(), rev: 0, dirty: true, waiting: 0 });
  openSyncSheet();
  await runSync();
  stopLive();
  watchLive();
});
// A new id and key; the old shared plan is deleted so its link stops working.
$('sync-new').addEventListener('click', async () => {
  closeMenu();
  try {
    await stopSharing(sync);
  } catch (err) {
    say(err.message);
    return;
  }
  saveSync({ id: newSyncId(), key: newSyncKey(), rev: 0, dirty: true, waiting: 0 });
  syncFailed = {};
  openSyncSheet();
  await runSync();
});
// Only this phone stops; the shared plan stays for the other phone.
$('sync-stop').addEventListener('click', () => {
  closeMenu();
  saveSync(null);
  stopLive();
  syncFailed = {};
  showSyncStatus();
  say('Sync is off on this phone. The plan stays here, and your partner can keep using the link.');
});
$('sync-show').addEventListener('click', () => {
  closeMenu();
  openSyncSheet();
});
$('sync-share').addEventListener('click', async () => {
  try {
    await navigator.share({ title: 'Seating plan sync link', url: $('sync-link').value });
  } catch (err) {
    if (err.name !== 'AbortError') say('Could not share. Copy the link instead.');
  }
});
$('sync-copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('sync-link').value);
    say('Sync link copied.');
  } catch {
    $('sync-link').select();
  }
});
$('sync-done').addEventListener('click', () => { $('sync-sheet').hidden = true; });

$('sync-join').addEventListener('click', () => {
  closeMenu();
  $('join-link').value = '';
  $('join-sheet').hidden = false;
});
$('join-cancel').addEventListener('click', () => { $('join-sheet').hidden = true; });
$('join-sheet').addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const { id, key } = parseSyncLink($('join-link').value);
    const out = await syncNow({ id, key, rev: 0, dirty: false, plan });
    localStorage.setItem(PREVIOUS_KEY, JSON.stringify(plan));
    saveSync({ id, key, rev: out.rev, base: out.base, dirty: false, waiting: 0,
      syncedAt: new Date().toISOString() });
    show(out.plan);
    $('join-sheet').hidden = true;
    say('');
    syncFailed = {};
    showSyncStatus();
    stopLive();
    watchLive();
  } catch (err) {
    say(err.message);
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    runSync();
    watchLive();
  } else {
    stopLive();
  }
});
window.addEventListener('online', () => {
  runSync();
  stopLive();
  watchLive();
});

if (ON_PAGES) {
  $('moved-link').href = APP_HOME;
  $('moved-link').textContent = APP_HOME.replace(/^https:\/\//, '').replace(/\/$/, '');
  $('moved').hidden = false;
}
render();
showSyncStatus();
runSync();
watchLive();
// A Sync link opened in this browser offers to join it.
if (!sync && !ON_PAGES && /#sync=/.test(location.hash)) {
  $('join-link').value = location.href;
  $('join-sheet').hidden = false;
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}
