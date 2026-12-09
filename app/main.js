// The app page: draws the plan, handles drag and sheets, autosaves.
// It holds no rules of its own; it asks plan.js.
import {
  emptyPlan, addCategory, pasteGuests, addTable, seatGuest, tableCounts,
  unseatedGuests, toPlanFile, fromPlanFile,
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

function render() {
  const floor = $('floor');
  floor.replaceChildren();
  for (const table of plan.tables) {
    const { confirmed, invited, seats } = tableCounts(plan, table);
    const g = document.createElementNS(SVG, 'g');
    g.dataset.tableId = table.id;
    g.setAttribute('transform', `translate(${table.x * 2 + 6} ${table.y * 2 + 6})`);
    const circle = document.createElementNS(SVG, 'circle');
    circle.setAttribute('r', '4');
    circle.setAttribute('class', 'table');
    g.append(circle);
    table.seats.forEach((seat, i) => {
      const angle = (2 * Math.PI * i) / seats;
      const dot = document.createElementNS(SVG, 'circle');
      dot.setAttribute('cx', (5 * Math.cos(angle)).toFixed(2));
      dot.setAttribute('cy', (5 * Math.sin(angle)).toFixed(2));
      dot.setAttribute('r', '0.8');
      const guest = plan.guests.find((x) => x.id === seat.guestId);
      const colour = guest && plan.categories.find((c) => c.id === guest.categoryId)?.colour;
      dot.setAttribute('class', guest ? 'seat taken' : 'seat');
      if (colour) dot.setAttribute('fill', colour);
      g.append(dot);
    });
    for (const [text, dy] of [[table.name, -0.6], [`${confirmed}/${seats} · ${invited}/${seats}`, 1.4]]) {
      const label = document.createElementNS(SVG, 'text');
      label.setAttribute('y', String(dy));
      label.textContent = text;
      g.append(label);
    }
    floor.append(g);
  }

  const list = $('unseated');
  list.replaceChildren();
  for (const guest of unseatedGuests(plan)) {
    const li = document.createElement('li');
    li.textContent = guest.name;
    li.dataset.guestId = guest.id;
    const colour = plan.categories.find((c) => c.id === guest.categoryId)?.colour;
    if (colour) li.style.borderColor = colour;
    list.append(li);
  }
}

// --- drag a name onto a table (Pointer Events, see ADR 0003) -------------

$('unseated').addEventListener('pointerdown', (event) => {
  const chip = event.target.closest('li[data-guest-id]');
  if (!chip) return;
  event.preventDefault();
  chip.setPointerCapture(event.pointerId);
  const ghost = chip.cloneNode(true);
  ghost.className = 'ghost';
  document.body.append(ghost);
  const follow = (e) => {
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
  };
  follow(event);
  const end = (e) => {
    chip.removeEventListener('pointermove', follow);
    chip.removeEventListener('pointerup', end);
    chip.removeEventListener('pointercancel', end);
    ghost.remove();
    if (e.type !== 'pointerup') return;
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-table-id]');
    if (!target) return;
    try {
      change(seatGuest(plan, chip.dataset.guestId, target.dataset.tableId));
      say('');
    } catch (err) {
      say(err.message);
    }
  };
  chip.addEventListener('pointermove', follow);
  chip.addEventListener('pointerup', end);
  chip.addEventListener('pointercancel', end);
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
  change(addTable(plan, { name: `Table ${n + 1}`, x: (n % 3) * 6, y: Math.floor(n / 3) * 6 }));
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
