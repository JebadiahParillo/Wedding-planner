// Scope #21: the sync client. Pushes this phone's Plan when it changed,
// otherwise pulls what the other phone sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { PlanStore } from '../server/worker.js';
import { memoryPlans } from '../server/memory.js';
import {
  newSyncId, newSyncKey, syncLink, parseSyncLink, syncNow, stopSharing, syncStatus, watchPlan,
} from '../app/sync.js';
import { emptyPlan, addTable, renameTable, pasteGuests, addRoomFeature, upgradePlan } from '../app/plan.js';

// A fetch that talks to the real worker code, in memory.
function server() {
  const env = { PLANS: memoryPlans(PlanStore) };
  const fetchFn = (url, init) => worker.fetch(new Request(new URL(url, 'https://x/'), init), env);
  fetchFn.env = env;
  return fetchFn;
}
const KEY = newSyncKey();
const plan = (name) => addTable(emptyPlan(), { name, x: 0, y: 0 });

test('a sync id is 32 hex characters and new each time', () => {
  assert.match(newSyncId(), /^[0-9a-f]{32}$/);
  assert.notEqual(newSyncId(), newSyncId());
});

test('a sync key is 32 random bytes, base64url', () => {
  assert.match(newSyncKey(), /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(newSyncKey(), newSyncKey());
});

test('a sync link carries the id and key after "#", and other text is refused', () => {
  const id = newSyncId();
  const link = syncLink('https://example.com/app/index.html?x=1', id, KEY);
  assert.equal(link, `https://example.com/app/#sync=${id}.${KEY}`);
  assert.deepEqual(parseSyncLink(`  ${link}\n`), { id, key: KEY });
  assert.throws(() => parseSyncLink('https://example.com/'), /isn't a sync link/);
  assert.throws(() => parseSyncLink(`https://example.com/#sync=${id}`), /isn't a sync link/);
});

test('the server stores the plan encrypted: no guest name in it', async () => {
  const fetchFn = server();
  const id = newSyncId();
  const mine = addTable(emptyPlan(), { name: 'Table Zebedee', x: 0, y: 0 });
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: mine });
  const stored = await fetchFn.env.PLANS.get(id).storage.get('plan');
  assert.equal(stored.rev, 1);
  assert.doesNotMatch(stored.data, /Zebedee/);
  const back = await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: false, plan: emptyPlan() });
  assert.deepEqual(back.plan, mine);
});

test('the wrong key cannot read the plan', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('A') });
  await assert.rejects(syncNow({ fetchFn, id, key: newSyncKey(), rev: 0, dirty: false,
    plan: emptyPlan() }), /sync link is wrong/);
});

test('turning sync on pushes the plan as revision 1', async () => {
  const fetchFn = server();
  const id = newSyncId();
  const mine = plan('Mine');
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: mine });
  assert.deepEqual(out, { rev: 1, base: mine, plan: null, previous: null, clashes: [], dirty: false });
});

test('a phone with no changes pulls the other phone\'s plan', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('From A') });
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: false, plan: emptyPlan() });
  assert.equal(out.rev, 1);
  assert.equal(out.plan.tables[0].name, 'From A');
  assert.deepEqual(out.base, out.plan);
  assert.equal(out.previous, null);
});

test('older synced plans are upgraded before pulling or merging room features', async () => {
  const fetchFn = server();
  const id = newSyncId();
  const old = plan('Table 1');
  old.version = 1;
  delete old.roomFeatures;
  delete old.tables[0].shape;
  delete old.tables[0].turn;
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: old });
  const pulled = await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: false, plan: emptyPlan() });
  assert.deepEqual(pulled.plan, upgradePlan(old));
  const mine = addRoomFeature(upgradePlan(old));
  const theirs = renameTable(old, old.tables[0].id, 'Top');
  await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, plan: theirs });
  const merged = await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, plan: mine, base: old });
  assert.equal(merged.plan.tables[0].name, 'Top');
  assert.deepEqual(merged.plan.roomFeatures, mine.roomFeatures);
  assert.equal(merged.plan.version, 2);
});

test('a phone already up to date gets nothing new', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('A') });
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: false, plan: plan('A'),
    base: plan('A') });
  assert.equal(out.rev, 1);
  assert.equal(out.plan, null);
});

// Scope #22: a refused push merges instead of losing this phone's edits.
test('a push the other phone beat merges both, keeps mine as previous, and pushes again', async () => {
  const fetchFn = server();
  const id = newSyncId();
  const base = pasteGuests(plan('Table 1'), 'Ada', null);
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: base });
  const theirs = renameTable(base, base.tables[0].id, 'Top table');
  await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, plan: theirs, base });
  const mine = pasteGuests(base, 'Bo', null);

  const out = await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, plan: mine, base });
  assert.equal(out.rev, 2);
  assert.deepEqual(out.base, theirs);
  assert.equal(out.plan.tables[0].name, 'Top table');
  assert.deepEqual(out.plan.guests.map((g) => g.name), ['Ada', 'Bo']);
  assert.deepEqual(out.previous, mine);
  assert.deepEqual(out.clashes, []);
  assert.equal(out.dirty, true);

  const again = await syncNow({ fetchFn, id, key: KEY, rev: out.rev, dirty: true, plan: out.plan,
    base: out.base });
  assert.deepEqual(again, { rev: 3, base: out.plan, plan: null, previous: null, clashes: [],
    dirty: false });
});

test('a merge names what both phones changed', async () => {
  const fetchFn = server();
  const id = newSyncId();
  const base = plan('Table 1');
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: base });
  await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, base,
    plan: renameTable(base, base.tables[0].id, 'Theirs') });
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, base,
    plan: renameTable(base, base.tables[0].id, 'Mine') });
  assert.equal(out.plan.tables[0].name, 'Theirs');
  assert.deepEqual(out.clashes, ['Theirs']);
});

test('a merge that only takes theirs has nothing to push', async () => {
  const fetchFn = server();
  const id = newSyncId();
  const base = plan('Table 1');
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: base });
  const theirs = renameTable(base, base.tables[0].id, 'Theirs');
  await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, base, plan: theirs });
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, base, plan: base });
  assert.deepEqual(out.plan, theirs);
  assert.equal(out.dirty, false);
  assert.equal(out.previous, null);
});

test('joining a plan nobody has pushed is refused', async () => {
  await assert.rejects(syncNow({ fetchFn: server(), id: newSyncId(), key: KEY, rev: 0, dirty: false,
    plan: emptyPlan() }), /No shared plan/);
});

test('no connection is an error the app can show', async () => {
  const fetchFn = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(syncNow({ fetchFn, id: newSyncId(), key: KEY, rev: 0, dirty: true,
    plan: emptyPlan() }), /Offline/);
});

// Scope #23: only a phone with the Sync link can change the plan, and a
// replaced link stops working.
test('a phone with the id but another key cannot overwrite the plan', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('A') });
  await assert.rejects(syncNow({ fetchFn, id, key: newSyncKey(), rev: 1, dirty: true,
    plan: plan('Evil') }), /doesn't match/);
  const stored = await fetchFn.env.PLANS.get(id).storage.get('plan');
  assert.equal(stored.rev, 1);
  assert.doesNotMatch(JSON.stringify(stored), new RegExp(KEY));
});

test('stopping sharing an old link: the other phone is told the link was replaced', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('A') });
  await stopSharing({ fetchFn, id, key: KEY });
  await assert.rejects(syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: false, plan: plan('A') }),
    /replaced/);
  await assert.rejects(syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, plan: plan('B') }),
    /replaced/);
});

test('stopping sharing needs the right key, and offline is an error', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('A') });
  await assert.rejects(stopSharing({ fetchFn, id, key: newSyncKey() }), /doesn't match/);
  const offline = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(stopSharing({ fetchFn: offline, id, key: KEY }), /Offline/);
});

test('the status line says when it last synced and what is waiting', () => {
  const now = Date.parse('2026-12-09T12:00:00Z');
  const ago = (min) => new Date(now - min * 60_000).toISOString();
  assert.equal(syncStatus({}, now), 'Not synced yet');
  assert.equal(syncStatus({ syncedAt: ago(0.2) }, now), 'Synced just now');
  assert.equal(syncStatus({ syncedAt: ago(2) }, now), 'Synced 2 min ago');
  assert.equal(syncStatus({ syncedAt: ago(125) }, now), 'Synced 2 h ago');
  assert.equal(syncStatus({ syncedAt: ago(3000) }, now), 'Synced 2 days ago');
  assert.equal(syncStatus({ syncedAt: ago(2), waiting: 1 }, now), '1 change waiting');
  assert.equal(syncStatus({ syncedAt: ago(2), waiting: 3, offline: true }, now),
    'Offline, 3 changes waiting');
  assert.equal(syncStatus({ syncedAt: ago(2), offline: true }, now), 'Offline');
  assert.equal(syncStatus({ syncedAt: ago(2), error: 'Sync failed (500)' }, now), 'Sync failed (500)');
});

test('an offline error says so, for the status line', async () => {
  const fetchFn = async () => { throw new TypeError('Failed to fetch'); };
  const err = await syncNow({ fetchFn, id: newSyncId(), key: KEY, rev: 0, dirty: true,
    plan: emptyPlan() }).catch((e) => e);
  assert.equal(err.offline, true);
});

// Scope #25: live updates while the app is open.
class FakeSocket {
  static last;
  constructor(url) { this.url = url; FakeSocket.last = this; }
  close() { this.closed = true; this.onclose?.(); }
}

test('watching a plan opens a socket beside the page and reports new revisions', () => {
  const heard = [];
  let closes = 0;
  const watch = watchPlan({ pageUrl: 'https://x.dev/app/index.html#sync=abc', id: 'f'.repeat(32),
    onRev: (rev) => heard.push(rev), onClose: () => closes++, WebSocketImpl: FakeSocket });
  assert.equal(FakeSocket.last.url, `wss://x.dev/app/sync/${'f'.repeat(32)}`);
  FakeSocket.last.onmessage({ data: '{"rev":4}' });
  FakeSocket.last.onmessage({ data: 'not json' });
  FakeSocket.last.onmessage({ data: '{"rev":"x"}' });
  assert.deepEqual(heard, [4]);
  FakeSocket.last.onclose();
  assert.equal(closes, 1);
  watch.close();
  assert.equal(FakeSocket.last.closed, true);
  assert.equal(closes, 1, 'closing on purpose is not reported as a drop');
});

test('a page on http watches over ws', () => {
  watchPlan({ pageUrl: 'http://localhost:4173/', id: 'a'.repeat(32), onRev() {}, onClose() {},
    WebSocketImpl: FakeSocket });
  assert.equal(FakeSocket.last.url, `ws://localhost:4173/sync/${'a'.repeat(32)}`);
});
