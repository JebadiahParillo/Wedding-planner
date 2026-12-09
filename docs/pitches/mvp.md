---
summary: Pitch for the Wedding Planner MVP, guest list plus table seating on one iPhone, shaped from docs/brief.md.
---
# Pitch: Seating plan MVP

- Appetite: small batch, 2 weeks (the brief allows 2–4; this is the fixed limit, not an estimate)
- Shaped by: Jeb with Claude, 2026-12-09 (draft, waiting on Jeb)
- Tracker: none yet; set up at `/setup-repo` in phase 4
- Brief: [docs/brief.md](../brief.md)

## Problem

Jeb and their partner are planning their own wedding: up to 150 guests and
20 tables. The guest list lives in one place and the seating in another,
so every time someone RSVPs no, or a table moves, they redo the seating by
hand and lose track of who has a backup. The wedding sites that do this
(Zola, The Knot, Joy, Bridebook) want an account and push vendors,
registries and websites. They want one free app on her phone that holds
the list and the tables together and keeps up as the plan changes.

> TODO Jeb: replace this with one real moment from your planning so far
> (e.g. "last week a table of 8 lost two people and we…").

## Solution

Three places, all on her phone, with data kept on the phone.

### Breadboard

```
[Floor plan]
  tables drawn as circles or rectangles, each with a name and "5/8 · 7/8"
  (confirmed / invited out of seats)
  - drag a table → it moves (snaps to a grid)
  - tap a table → [Table]
  - "+ Table" → new table in the middle → [Table]
  - "Guests" → [Guest list]
  - "Share plan" → OS share sheet with plan file
  - "Open plan" → file picker → "Replace your plan? (a backup is kept)" → [Floor plan]

[Table]
  name, shape (round | rectangle), seat count
  seats 1..N, each: guest, or empty; optional backup guest
  - tap empty seat → pick from unseated guests → seat filled
  - tap filled seat → change guest | set backup | clear
  - "Delete table" → its guests go back to unseated → [Floor plan]

[Guest list]
  every guest: name, RSVP (invited | yes | no), table or "unseated"
  filter: all | unseated | no RSVP yet
  - "+ Guest" → type a name
  - "Paste list" → one name per line → many guests added
  - tap guest → change name or RSVP, or delete
  - tap a guest's table → [Table]
```

A seat whose guest says **no** shows its backup instead and flags the
table, so a declined guest is visible on the floor plan without opening it.

### Alternatives considered

1. **Drag guests onto tables on the floor plan.** The most direct, but on a
   phone with 20 tables the targets are tiny and drag fights scrolling.
   Rejected for v1.
2. **Floor plan for tables, a table sheet for seating** (chosen). Dragging
   is only for tables, which are big targets; seating is tap and pick,
   which works one-handed.
3. **List only, with a table picker per guest; the floor plan read-only.**
   Simplest to build, but loses the "drag tables around" job in the brief.
   Kept as the fallback if the floor plan blows the appetite.

### Layout

> TODO Jeb: attach a fat-marker sketch (photo of paper is fine) of the
> floor plan and the table sheet; `/visual-refine` it at shaping fidelity
> into `docs/pitches/mvp/`.

## Rabbit holes

- **Data lost if the phone clears storage** → patched. A home-screen web app
  on iOS keeps its own days-of-use counter and isn't under Safari's 7-day
  cap ([WebKit, Wilander](https://bugs.webkit.org/show_bug.cgi?id=237350);
  checked 2026-12-09). Still: "Share plan" is the backup, and the app shows
  when the plan was last exported.
- **Opening a shared plan file** → patched. iOS web apps can't register as a
  file handler or share target (File Handling API: Safari not supported,
  [Chrome docs](https://developer.chrome.com/docs/capabilities/web-apis/file-handling),
  checked 2026-12-09), so the other person saves the file and taps
  "Open plan" inside the app. Sending uses the share sheet
  (`navigator.share` with files, Safari 14+, [web.dev](https://web.dev/articles/web-share)),
  falling back to a download.
- **Dragging tables on a small screen** → patched: the floor plan is a fixed
  area that fits the screen, no zoom or pan, tables snap to a grid. Spike
  this first on her actual iPhone; if it isn't good in 2 days, fall back to
  alternative 3.
- **Typing 150 names on a phone** → patched with "Paste list".
- **Two phones editing at once** → cut. Opening a file replaces the whole
  plan after asking and keeps the old one as a backup; no merging.
- **Same name twice** (two Sams) → patched: guests have their own IDs; names
  needn't be unique.
- **File format changing later** → patched: the file carries a version
  number from day one.
- **Stack choice** → not here; phase 3 (`/new-app architecture`).

## No-gos

- Anything guest-facing, invitations, vendors, budget, registry, website.
- Live sync or merging between phones.
- Drawing the venue: room shapes, walls, dance floor, zoom or pan.
- Couples, households or plus-one grouping, meal choices, notes per guest.
- Seat positions around a table (seats are a list, not a drawing).
- A native App Store app.

## Done means

- Live on GitHub Pages and added to her iPhone home screen; opens full
  screen and works in airplane mode.
- She enters the real guest list (pasted), makes the tables, seats
  everyone, marks RSVPs, and the counts and backups show correctly.
- A plan shared from her phone opens on Jeb's with "Open plan", and back
  again, without losing anything.
- `scripts/check` and CI green on `main` (from phase 4).
