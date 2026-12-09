// The app page: draws the plan, handles drag and sheets, autosaves.
// It holds no rules of its own; it asks plan.js.
import {
  emptyPlan, addCategory, pasteGuests, addTable, seatGuest, tableCounts,
  unseatedGuests, toPlanFile, fromPlanFile, seatAt, unseatGuest, moveTable, guestColour,
} from './plan.js';

const PLAN_KEY = 'wp.plan';
const PREVIOUS_KEY = 'wp.previous';
const COLOURS = ['#c0392b', '#2471a3', '#229954', '#b9770e', '#7d3c98', '#17a589'];
const SVG = 'http://www.w3.org/2000/svg';

const $ = (id) => document.getElementById(id);
let plan = load();
let pendingFile = null;

function load() {
  try {
    return JSON.parse(localStorage.getItem(PLAN_KEY)) || emptyPlan();
  } catch {
    return emptyPlan();
  }
}

function change(next) {
  next.updatedAt = new Date().toISOString();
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
const PAD = 6; // room around the tables
const guestName = (id) => plan.guests.find((g) => g.id === id)?.name;

function svg(tag, attrs = {}) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function render() {
  const floor = $('floor');
  floor.replaceChildren();
  for (const table of plan.tables) {
    const { confirmed, invited, seats } = tableCounts(plan, table);
    const g = svg('g', { transform: `translate(${table.x * CELL + PAD} ${table.y * CELL + PAD})` });
    g.dataset.tableId = table.id;
    g.append(svg('circle', { r: 4, class: 'table' }));
    for (const [text, dy] of [[table.name, -0.6], [`${confirmed}/${seats} · ${invited}/${seats}`, 1.4]]) {
      const label = svg('text', { y: dy });
      label.textContent = text;
      g.append(label);
    }
    table.seats.forEach((seat, i) => {
      const angle = (2 * Math.PI * i) / seats - Math.PI / 2;
      const name = guestName(seat.guestId);
      const dot = svg('circle', {
        cx: (5.2 * Math.cos(angle)).toFixed(2), cy: (5.2 * Math.sin(angle)).toFixed(2), r: 1,
        class: name ? 'seat taken' : 'seat', 'aria-label': `Seat ${i + 1}: ${name || 'empty'}`,
      });
      dot.dataset.seatIndex = i;
      if (name) dot.dataset.guestId = seat.guestId;
      const colour = guestColour(plan, seat.guestId);
      if (colour) dot.style.fill = colour;
      g.append(dot);
    });
    floor.append(g);
  }

  const list = $('unseated');
  list.replaceChildren();
  for (const guest of unseatedGuests(plan)) {
    const li = document.createElement('li');
    li.textContent = guest.name;
    li.dataset.guestId = guest.id;
    const colour = guestColour(plan, guest.id);
    if (colour) li.style.borderColor = colour;
    list.append(li);
  }
}

// --- drag (Pointer Events, see ADR 0003) ----------------------------------

// Follows one finger from press to lift. A press that barely moves is a tap.
function track(event, { onMove, onDrop, onTap }) {
  const el = event.currentTarget;
  const x0 = event.clientX;
  const y0 = event.clientY;
  let moved = false;
  event.preventDefault();
  el.setPointerCapture(event.pointerId);
  const move = (e) => {
    if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
    moved = true;
    onMove(e, e.clientX - x0, e.clientY - y0);
  };
  const end = (e) => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', end);
    el.removeEventListener('pointercancel', end);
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
    onDrop(e, dx, dy) {
      if (!e) return render();
      return attempt(() => moveTable(plan, table.id, table.x + (dx * scale) / CELL,
        table.y + (dy * scale) / CELL));
    },
  });
}

$('unseated').addEventListener('pointerdown', (event) => {
  const chip = event.target.closest('li[data-guest-id]');
  if (chip) dragGuest(event, chip.dataset.guestId, false);
});

$('floor').addEventListener('pointerdown', (event) => {
  const seatEl = event.target.closest('[data-seat-index]');
  const tableEl = event.target.closest('[data-table-id]');
  if (seatEl?.dataset.guestId) dragGuest(event, seatEl.dataset.guestId, true);
  else if (tableEl) dragTable(event, tableEl);
});

// --- sheets and buttons --------------------------------------------------

$('paste-open').addEventListener('click', () => { $('paste-sheet').hidden = false; });
$('paste-cancel').addEventListener('click', () => { $('paste-sheet').hidden = true; });
$('paste-sheet').addEventListener('submit', (event) => {
  event.preventDefault();
  let next = plan;
  const name = $('paste-category').value.trim();
  let category = next.categories.find((c) => c.name === name);
  if (name && !category) {
    next = addCategory(next, { name, colour: COLOURS[next.categories.length % COLOURS.length] });
    category = next.categories.at(-1);
  }
  change(pasteGuests(next, $('paste-names').value, category ? category.id : null));
  event.target.reset();
  $('paste-sheet').hidden = true;
});

$('add-table').addEventListener('click', () => {
  const n = plan.tables.length;
  change(addTable(plan, { name: `Table ${n + 1}`, x: (n % 3) * 7, y: Math.floor(n / 3) * 7 }));
});

$('share').addEventListener('click', async () => {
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

render();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(() => {});
}
