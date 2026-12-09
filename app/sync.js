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

async function send(fetchFn, url, init) {
  try {
    return await fetchFn(url, init);
  } catch {
    throw new Error('Offline: changes will sync when there is a connection.');
  }
}

// One round with the server. Pushes when this phone changed the plan since
// the last sync, otherwise pulls. Returns the new revision, the plan to show
// (null when this phone's plan is already the latest), and the plan this
// phone lost because the other phone pushed first (null when nothing was).
export async function syncNow({ fetchFn = fetch, id, key, rev, dirty, plan }) {
  const url = `sync/${id}`;
  if (dirty) {
    const res = await send(fetchFn, url, { method: 'PUT',
      body: JSON.stringify({ baseRev: rev, data: await encrypt(key, plan) }) });
    if (res.ok) return { rev: (await res.json()).rev, plan: null, lost: null };
    if (res.status !== 409) throw new Error(`Sync failed (${res.status})`);
    const theirs = await res.json();
    return { rev: theirs.rev, plan: await decrypt(key, theirs.data), lost: plan };
  }
  const res = await send(fetchFn, url);
  if (res.status === 404) throw new Error('No shared plan at that sync link.');
  if (!res.ok) throw new Error(`Sync failed (${res.status})`);
  const theirs = await res.json();
  if (theirs.rev === rev) return { rev, plan: null, lost: null };
  return { rev: theirs.rev, plan: await decrypt(key, theirs.data), lost: null };
}
