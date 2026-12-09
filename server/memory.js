// An in-memory stand-in for the Durable Object namespace, so the worker runs
// in node --test and in the local server (scripts/serve.js) without Cloudflare.
export function memoryPlans(Store) {
  const objects = new Map();
  return {
    idFromName: (name) => name,
    get(id) {
      if (!objects.has(id)) {
        const data = new Map();
        const storage = {
          get: async (k) => structuredClone(data.get(k)),
          put: async (k, v) => { data.set(k, structuredClone(v)); },
          delete: async (k) => data.delete(k),
        };
        // Open sockets, as Cloudflare's hibernation API keeps them.
        const sockets = new Set();
        const ctx = { storage,
          acceptWebSocket: (ws) => sockets.add(ws),
          getWebSockets: () => [...sockets].filter((ws) => !ws.closed) };
        const store = new Store(ctx);
        store.ctx = ctx;
        objects.set(id, store);
      }
      return objects.get(id);
    },
  };
}
