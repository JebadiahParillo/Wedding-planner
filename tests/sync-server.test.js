// Scope #21: the sync server. One Durable Object per Plan holds the latest
// revision and the plan's data, and accepts a push only from a phone that has
// seen that revision.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { PlanStore } from '../server/worker.js';
import { memoryPlans } from '../server/memory.js';

const ID = '0123456789abcdef0123456789abcdef';
const env = () => ({ PLANS: memoryPlans(PlanStore) });
const call = (e, method, body, id = ID) => worker.fetch(new Request(`https://x/sync/${id}`,
  { method, body: body && JSON.stringify(body) }), e);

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
  assert.equal((await call(e, 'DELETE')).status, 405);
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
