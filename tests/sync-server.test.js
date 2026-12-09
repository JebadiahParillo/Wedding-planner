// Scope #21: the sync server. One Durable Object per Plan holds the latest
// revision and the plan's data, and accepts a push only from a phone that has
// seen that revision.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { PlanStore } from '../server/worker.js';
import { memoryPlans } from '../server/memory.js';

const ID = '0123456789abcdef0123456789abcdef';
const env = () => ({ PLANS: memoryPlans(PlanStore) });
const TOKEN = 'write-token-from-the-sync-link';
// Pushes carry the write token unless a test gives its own body.
const call = (e, method, body, id = ID) => worker.fetch(new Request(`https://x/sync/${id}`,
  { method, body: body && JSON.stringify(method === 'PUT' ? { token: TOKEN, ...body } : body) }), e);

test('an unknown plan is 404', async () => {
  assert.equal((await call(env(), 'GET')).status, 404);
});

test('the first push creates revision 1, and a pull returns it', async () => {
  const e = env();
  const res = await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { rev: 1 });
  const got = await call(e, 'GET');
  assert.deepEqual(await got.json(), { rev: 1, data: 'plan A' });
});

test('a push on the current revision moves it on', async () => {
  const e = env();
  await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  const res = await call(e, 'PUT', { baseRev: 1, data: 'plan B' });
  assert.deepEqual(await res.json(), { rev: 2 });
});

test('a push on a stale revision is refused with what the server has', async () => {
  const e = env();
  await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  await call(e, 'PUT', { baseRev: 1, data: 'plan B' });
  const res = await call(e, 'PUT', { baseRev: 1, data: 'plan C' });
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { rev: 2, data: 'plan B' });
});

test('plans with different ids are separate', async () => {
  const e = env();
  await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  assert.equal((await call(e, 'GET', null, 'f'.repeat(32))).status, 404);
});

test('a malformed id or body is refused', async () => {
  const e = env();
  assert.equal((await call(e, 'GET', null, 'not-an-id')).status, 400);
  assert.equal((await call(e, 'PUT', { baseRev: 'x', data: 'a' })).status, 400);
  assert.equal((await call(e, 'PUT', { baseRev: 0 })).status, 400);
  assert.equal((await call(e, 'POST')).status, 405);
  assert.equal((await call(e, 'PUT', { baseRev: 0, data: 'a', token: 7 })).status, 400);
});

test('a plan over 1 MB is refused', async () => {
  const res = await call(env(), 'PUT', { baseRev: 0, data: 'x'.repeat(1_000_001) });
  assert.equal(res.status, 413);
});

test('anything else goes to the app files', async () => {
  const e = { ...env(), ASSETS: { fetch: async () => new Response('app') } };
  const res = await worker.fetch(new Request('https://x/index.html'), e);
  assert.equal(await res.text(), 'app');
});

// Scope #23: only a phone with the Sync link can change or delete the plan.
test('a push with another write token is refused, and the token is not stored', async () => {
  const e = env();
  await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  const res = await call(e, 'PUT', { baseRev: 1, data: 'evil', token: 'guessed' });
  assert.equal(res.status, 403);
  assert.deepEqual(await (await call(e, 'GET')).json(), { rev: 1, data: 'plan A' });
  const stored = await e.PLANS.get(ID).storage.get('plan');
  assert.doesNotMatch(JSON.stringify(stored), new RegExp(TOKEN));
});

test('a refused push for a stale revision does not show the token hash', async () => {
  const e = env();
  await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  const res = await call(e, 'PUT', { baseRev: 0, data: 'plan B' });
  assert.deepEqual(Object.keys(await res.json()).sort(), ['data', 'rev']);
});

test('a plan pushed before write tokens takes the first token it is given', async () => {
  const e = env();
  await e.PLANS.get(ID).storage.put('plan', { rev: 3, data: 'old plan' });
  assert.equal((await call(e, 'PUT', { baseRev: 3, data: 'plan B' })).status, 200);
  assert.equal((await call(e, 'PUT', { baseRev: 4, data: 'evil', token: 'other' })).status, 403);
});

test('delete with the write token removes the plan; without it, nothing happens', async () => {
  const e = env();
  await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  assert.equal((await call(e, 'DELETE', { token: 'guessed' })).status, 403);
  assert.equal((await call(e, 'GET')).status, 200);
  assert.equal((await call(e, 'DELETE', { token: TOKEN })).status, 200);
  assert.equal((await call(e, 'GET')).status, 404);
  assert.equal((await call(e, 'DELETE', { token: TOKEN })).status, 404);
});

test('a push to a deleted plan from an old revision is 404, not a new plan', async () => {
  const e = env();
  await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  await call(e, 'DELETE', { token: TOKEN });
  assert.equal((await call(e, 'PUT', { baseRev: 1, data: 'plan B' })).status, 404);
  assert.equal((await call(e, 'GET')).status, 404);
});

// Scope #25: phones that are open hear when the revision moves.
test('a push tells every open phone the new revision, and skips a dead one', async () => {
  const e = env();
  const heard = [];
  const ctx = e.PLANS.get(ID).ctx;
  ctx.acceptWebSocket({ send: (text) => heard.push(JSON.parse(text)) });
  ctx.acceptWebSocket({ send: () => { throw new Error('gone'); } });
  await call(e, 'PUT', { baseRev: 0, data: 'plan A' });
  await call(e, 'PUT', { baseRev: 0, data: 'stale' });
  await call(e, 'PUT', { baseRev: 1, data: 'plan B' });
  assert.deepEqual(heard, [{ rev: 1 }, { rev: 2 }]);
});

test('a closing socket is closed by the plan store', async () => {
  const e = env();
  let closed = false;
  await e.PLANS.get(ID).webSocketClose({ close: () => { closed = true; } }, 1000, 'bye');
  assert.equal(closed, true);
});
