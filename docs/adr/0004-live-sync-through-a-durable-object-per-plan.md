---
summary: Live sync keeps one encrypted Plan per Couple in a Cloudflare Durable Object, joined by a Sync link, with a revision check on every push.
---
# Live sync through one Durable Object per Plan

The two phones sync one **Plan** through a Cloudflare Worker
(`server/worker.js`). Each **Plan** has its own Durable Object (`PlanStore`)
holding only `{ rev, data }`: a revision number and the **Plan** encrypted
with AES-GCM on the phone. A push names the revision it was made on and is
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

- The phone that pushes second merges (#22): it keeps the **Plan** both
  phones last agreed on as the base, and `mergePlans(base, mine, theirs)` in
  `plan.js` keeps a change made on one phone, keeps the already-synced one
  where both changed the same field, and lets a delete beat an edit. Its own
  **Plan** from before the merge becomes the **Previous plan**.
- Anyone holding the **Sync link** can read and change the **Plan**; it is
  shared once, between the two phones. Losing every copy of it means the
  server copy can't be read; the **Plan file** stays as the manual backup.
- The app is served by the Worker as well as by GitHub Pages until #24 moves
  it. Sync only works on the Worker's address.
- `server/` runs the same in `node --test`, in `scripts/serve.js` (plans in
  memory) and on Cloudflare; only the storage differs.
