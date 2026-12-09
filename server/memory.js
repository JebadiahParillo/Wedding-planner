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
        objects.set(id, new Store({ storage }));
      }
      return objects.get(id);
    },
  };
}
