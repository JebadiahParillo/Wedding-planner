// Scope #21: the sync client. Pushes this phone's Plan when it changed,
// otherwise pulls what the other phone sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { PlanStore } from '../server/worker.js';
import { memoryPlans } from '../server/memory.js';
import { newSyncId, newSyncKey, syncLink, parseSyncLink, syncNow } from '../app/sync.js';
import { emptyPlan, addTable } from '../app/plan.js';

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
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('Mine') });
  assert.deepEqual(out, { rev: 1, plan: null, lost: null });
});

test('a phone with no changes pulls the other phone\'s plan', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('From A') });
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: false, plan: emptyPlan() });
  assert.equal(out.rev, 1);
  assert.equal(out.plan.tables[0].name, 'From A');
  assert.equal(out.lost, null);
});

test('a phone already up to date gets nothing new', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('A') });
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: false, plan: plan('A') });
  assert.deepEqual(out, { rev: 1, plan: null, lost: null });
});

test('a push the other phone beat takes theirs and hands back ours as lost', async () => {
  const fetchFn = server();
  const id = newSyncId();
  await syncNow({ fetchFn, id, key: KEY, rev: 0, dirty: true, plan: plan('A') });
  await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, plan: plan('A then B') });
  const mine = plan('A then C');
  const out = await syncNow({ fetchFn, id, key: KEY, rev: 1, dirty: true, plan: mine });
  assert.equal(out.rev, 2);
  assert.equal(out.plan.tables[0].name, 'A then B');
  assert.deepEqual(out.lost, mine);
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
