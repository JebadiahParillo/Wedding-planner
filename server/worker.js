// The Cloudflare Worker: serves the app's files, and /sync/<id> for live sync.
// Each Plan has its own Durable Object (PlanStore), which keeps the latest
// revision number and the plan's data and nothing else. See ADR 0004.
const ID = /^[0-9a-f]{32}$/;
const MAX_DATA = 1_000_000; // characters; a Plan is tens of KB

const json = (body, status = 200) => new Response(JSON.stringify(body),
  { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const match = path.match(/\/sync\/([^/]*)$/);
    if (!match) return env.ASSETS.fetch(request);
    if (!ID.test(match[1])) return json({ error: 'Bad sync id' }, 400);
    if (!['GET', 'PUT', 'DELETE'].includes(request.method)) return json({ error: 'Method' }, 405);
    return env.PLANS.get(env.PLANS.idFromName(match[1])).fetch(request);
  },
};

// Only a phone with the Sync link can change a plan: each push carries a
// write token the phone derives from the link's key. The Durable Object keeps
// only its SHA-256, so neither the key nor the token is stored.
async function hash(token) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// GET: { rev, data } or 404.
// PUT { baseRev, data, token }: { rev } when baseRev is the current revision,
//   else 409 with { rev, data } so the phone can merge; 403 for another token.
// DELETE { token }: removes the plan, so an old Sync link stops working.
export class PlanStore {
  constructor(ctx) {
    this.storage = ctx.storage;
  }

  async fetch(request) {
    const saved = await this.storage.get('plan');
    if (request.method === 'GET') {
      return saved ? json({ rev: saved.rev, data: saved.data }) : json({ error: 'No plan' }, 404);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'Bad body' }, 400);
    }
    if (typeof body?.token !== 'string') return json({ error: 'Bad body' }, 400);
    const tokenHash = await hash(body.token);
    // A plan pushed before write tokens existed takes the first one it gets.
    if (saved?.tokenHash && saved.tokenHash !== tokenHash) return json({ error: 'Wrong sync link' }, 403);

    if (request.method === 'DELETE') {
      if (!saved) return json({ error: 'No plan' }, 404);
      await this.storage.delete('plan');
      return json({});
    }
    if (!Number.isInteger(body.baseRev) || typeof body.data !== 'string') {
      return json({ error: 'Bad body' }, 400);
    }
    if (body.data.length > MAX_DATA) return json({ error: 'Too big' }, 413);
    if (!saved && body.baseRev !== 0) return json({ error: 'No plan' }, 404);
    const rev = saved?.rev ?? 0;
    if (body.baseRev !== rev) return json({ rev: saved.rev, data: saved.data }, 409);
    await this.storage.put('plan', { rev: rev + 1, data: body.data, tokenHash });
    return json({ rev: rev + 1 });
  }
}
