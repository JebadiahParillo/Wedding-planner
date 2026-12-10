// Live sync with the other phone (ADR 0004). No DOM and no storage: main.js
// keeps { id, key, rev, dirty } in localStorage and calls syncNow. The Plan is
// encrypted with AES-GCM (WebCrypto) before it leaves the phone.

export function newSyncId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const b64 = (bytes) => btoa(String.fromCharCode(...bytes))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (text) => Uint8Array.from(
  atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// The key that encrypts the Plan. It lives only in the Sync link and on the
// two phones; the server never sees it.
export function newSyncKey() {
  return b64(crypto.getRandomValues(new Uint8Array(32)));
}

// The Sync link: the app's address with the plan's id and key after "#",
// which browsers never send to a server.
export function syncLink(pageUrl, id, key) {
  const url = new URL(pageUrl);
  url.pathname = url.pathname.replace(/[^/]*$/, '');
  url.search = '';
  url.hash = `sync=${id}.${key}`;
  return url.href;
}

export function parseSyncLink(text) {
  const match = String(text).match(/#sync=([0-9a-f]{32})\.([A-Za-z0-9_-]{43})\s*$/);
  if (!match) throw new Error("That isn't a sync link. Copy the whole link from the other phone.");
  return { id: match[1], key: match[2] };
}

const aes = (key) => crypto.subtle.importKey('raw', unb64(key), 'AES-GCM', false,
  ['encrypt', 'decrypt']);

async function encrypt(key, plan) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(plan));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv },
    await aes(key), data));
  return `${b64(iv)}.${b64(sealed)}`;
}

async function decrypt(key, text) {
  try {
    const [iv, sealed] = text.split('.').map(unb64);
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await aes(key), sealed);
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    throw new Error('Could not open the shared plan: the sync link is wrong.');
  }
}

// The write token proves to the server that a push comes from a phone with
// the Sync link. It is derived from the key one way (HKDF), so the server,
// which sees the token, still can't work out the key.
async function writeToken(key) {
  const raw = await crypto.subtle.importKey('raw', unb64(key), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(),
    info: new TextEncoder().encode('wedding-planner write token') }, raw, 256);
  return b64(new Uint8Array(bits));
}

async function send(fetchFn, url, init) {
  let res;
  try {
    res = await fetchFn(url, init);
  } catch {
    throw Object.assign(new Error('Offline: changes will sync when there is a connection.'),
      { offline: true });
  }
  if (res.status === 403) throw new Error("This phone's sync link doesn't match the shared plan.");
  return res;
}

const REPLACED = 'This sync link was replaced. Ask your partner for the new one, or stop sync.';

import { mergePlans, upgradePlan } from './plan.js';

// Two plans hold the same Guests, Tables and Categories (when each was
// last changed doesn't count).
const sameContent = (a, b) => JSON.stringify({ ...a, updatedAt: null })
  === JSON.stringify({ ...b, updatedAt: null });

// One round with the server. Pushes when this phone changed the plan since
// the last sync, otherwise pulls. base is the plan as it was at revision rev,
// which both phones last agreed on. When the other phone pushed first, the
// two plans are merged (mergePlans) and the merge still has to be pushed.
// Returns:
//   rev, base   what to remember for the next round
//   plan        the plan to show, or null when this phone's is the latest
//   previous    this phone's plan before a merge changed it, or null
//   clashes     names of what both phones changed, where theirs was kept
//   dirty       true when the plan to show still has to be pushed
export async function syncNow({ fetchFn = fetch, id, key, rev, dirty, plan, base = null }) {
  const url = `sync/${id}`;
  const done = { previous: null, clashes: [], dirty: false };
  if (dirty) {
    const res = await send(fetchFn, url, { method: 'PUT', body: JSON.stringify({
      baseRev: rev, data: await encrypt(key, plan), token: await writeToken(key) }) });
    if (res.status === 404) throw new Error(REPLACED);
    if (res.ok) return { rev: (await res.json()).rev, base: plan, plan: null, ...done };
    if (res.status !== 409) throw new Error(`Sync failed (${res.status})`);
    const saved = await res.json();
    const theirs = upgradePlan(await decrypt(key, saved.data));
    const merged = mergePlans(base && upgradePlan(base), plan, theirs);
    const changedMine = !sameContent(merged.plan, plan) && !sameContent(plan, base ?? {});
    return { rev: saved.rev, base: theirs, plan: merged.plan,
      previous: changedMine ? plan : null, clashes: merged.clashes,
      dirty: !sameContent(merged.plan, theirs) };
  }
  const res = await send(fetchFn, url);
  if (res.status === 404) throw new Error(rev ? REPLACED : 'No shared plan at that sync link.');
  if (!res.ok) throw new Error(`Sync failed (${res.status})`);
  const saved = await res.json();
  if (saved.rev === rev) return { rev, base, plan: null, ...done };
  const theirs = upgradePlan(await decrypt(key, saved.data));
  return { rev: saved.rev, base: theirs, plan: theirs, ...done };
}

// "New sync link" and "Stop sync": deletes the shared plan, so the old link
// stops working on any phone that still has it.
export async function stopSharing({ fetchFn = fetch, id, key }) {
  const res = await send(fetchFn, `sync/${id}`, { method: 'DELETE',
    body: JSON.stringify({ token: await writeToken(key) }) });
  if (!res.ok && res.status !== 404) throw new Error(`Sync failed (${res.status})`);
}

// The status line in the menu. syncedAt: when the last round finished;
// waiting: changes not yet pushed; offline or error: how the last round failed.
export function syncStatus({ syncedAt, waiting = 0, offline = false, error = '' }, now = Date.now()) {
  const changes = `${waiting} change${waiting === 1 ? '' : 's'} waiting`;
  if (offline) return waiting ? `Offline, ${changes}` : 'Offline';
  if (error) return error;
  if (waiting) return changes;
  if (!syncedAt) return 'Not synced yet';
  const min = Math.floor((now - Date.parse(syncedAt)) / 60_000);
  if (min < 1) return 'Synced just now';
  if (min < 60) return `Synced ${min} min ago`;
  if (min < 48 * 60) return `Synced ${Math.floor(min / 60)} h ago`;
  return `Synced ${Math.floor(min / (24 * 60))} days ago`;
}

// Live updates (#25): a socket to the plan's Durable Object that reports
// each new revision while the app is open. onClose runs when the connection
// drops, not when close() is called. The phone still pulls on open and on
// return to the app, so a lost socket loses nothing.
export function watchPlan({ pageUrl, id, onRev, onClose, WebSocketImpl = WebSocket }) {
  const url = new URL(`sync/${id}`, pageUrl);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.hash = '';
  const ws = new WebSocketImpl(url.href);
  ws.onmessage = (event) => {
    let rev;
    try {
      ({ rev } = JSON.parse(event.data));
    } catch {
      return;
    }
    if (Number.isInteger(rev)) onRev(rev);
  };
  ws.onclose = () => onClose();
  return {
    close() {
      ws.onclose = null;
      ws.close();
    },
  };
}
