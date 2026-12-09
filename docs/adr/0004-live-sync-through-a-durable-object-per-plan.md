---
summary: Live sync keeps one encrypted Plan per Couple in a Cloudflare Durable Object, joined by a Sync link, with a revision check on every push.
---
# Live sync through one Durable Object per Plan

The two phones sync one **Plan** through a Cloudflare Worker
(`server/worker.js`). Each **Plan** has its own Durable Object (`PlanStore`)
holding only `{ rev, data, tokenHash }`: a revision number, the **Plan**
encrypted with AES-GCM on the phone, and the SHA-256 of a write token. A push names the revision it was made on and is
refused (409, with what the server has) if the other phone pushed first.
There are no accounts: the **Sync link** carries the plan's id and key after
`#`, which browsers never send to a server, so the server can't read a
**Guest**'s name. The phone stays offline-first: it saves to `localStorage`
as before and syncs on change, on open, on return to the app and on
reconnect. This is the server side of [ADR 0002](0002-one-plan-document-in-localstorage.md)'s
one plan document. Chosen by Jeb, 2026-12-09 ([pitch](../pitches/live-sync.md),
[options](../research/hosting.md)).

## Considered Options

- Supabase (Postgres, accounts): free projects pause after a quiet week.
- Firebase (Firestore, accounts): its SDK would be a dependency in `app/`.
- A CRDT library such as Automerge or Yjs: a dependency in `app/`; two
  people editing a few hundred records don't need one.
- Accounts and sign-in: more to build and to forget; the link is enough for
  two people.

## Consequences

- Only a phone with the **Sync link** can change or delete the **Plan** (#23):
  each push carries a write token derived from the link's key with HKDF, and
  the Durable Object keeps only the token's hash. The pitch said an HMAC of
  each push; a derived token is simpler and stops the same thing, since the
  server can't check an HMAC without the key. Anyone with the plan id can
  still read the ciphertext. "New sync link" deletes the old **Plan** on the
  server, so the old link stops working. Not built: a rate limit per address.

- The phone that pushes second merges (#22): it keeps the **Plan** both
  phones last agreed on as the base, and `mergePlans(base, mine, theirs)` in
  `plan.js` keeps a change made on one phone, keeps the already-synced one
  where both changed the same field, and lets a delete beat an edit. Its own
  **Plan** from before the merge becomes the **Previous plan**.
- Live updates (#25) are a nicety on top: a WebSocket per open phone, which
  the Durable Object accepts with the hibernation API and tells `{ rev }`
  after each push. An iPhone drops it when the app sleeps, so pulling on
  open, on return and on reconnect stays the real guarantee.
- Anyone holding the **Sync link** can read and change the **Plan**; it is
  shared once, between the two phones. Losing every copy of it means the
  server copy can't be read; the **Plan file** stays as the manual backup.
- The app is served by the Worker as well as by GitHub Pages until #24 moves
  it. Sync only works on the Worker's address.
- `server/` runs the same in `node --test`, in `scripts/serve.js` (plans in
  memory) and on Cloudflare; only the storage differs.
