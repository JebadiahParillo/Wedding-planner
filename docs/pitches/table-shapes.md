---
summary: Pitch for Table shapes (round, long, square, head table), turning Tables, and Room features such as a dance floor on the Floor plan.
---
# Pitch: Table shapes and the room

- Budget: small batch, up to 3 scopes; 2 sessions per scope
- Shaped by: Claude for Jeb, 2026-12-09; bet 2026-12-09
- Tracker: [#15](https://github.com/JebadiahParillo/Wedding-planner/issues/15), scopes #16, #17, #18
- Builds on: the MVP in PR #13 ([docs/pitches/mvp.md](mvp.md)), which cut
  "rectangle or custom table shapes" and "drawing the venue" as no-gos

## Problem

The MVP draws every **Table** as a round table with its **Seats** in a ring.
Most venues mix shapes: a long head table for the **Couple** and the wedding
party, long banquet tables down the room, maybe a few rounds. Today the
**Couple** can seat 8 people at "Table 3", but the **Floor plan** doesn't look
like the room they will walk into, so they can't judge who ends up facing
whom, who sits next to the dance floor, or whether 20 tables fit. They plan on
paper beside the app, which is the thing the app was meant to replace.

## Solution

### Shapes

A **Table** gets a **Shape**. Four, no more:

| Shape | Seats go | Grows with seat count |
| ----- | -------- | --------------------- |
| Round (today's default) | evenly round the edge | only past 12 seats, so seats never overlap (built in #16) |
| Long | down both long sides, alternating; none on the ends | yes, it gets longer |
| Square | evenly over the four sides | no |
| Head table | along one long side only, facing the room | yes, it gets longer |

Breadboard (Edit table sheet, which already holds name, seat count, delete):

```
Edit table sheet
  name  [ Table 3      ]
  seats [ 8 ]
  shape (Round) (Long) (Square) (Head)      <- new, one tap
  turn  [ ↻ ]                               <- new, scope 2
  [Delete]                      [Done]
        |
        v
Floor plan redraws the table and its seats; guests keep their seats
```

Changing shape never moves a **Guest**: seat 3 stays seat 3, only where it is
drawn changes. Where each **Seat** sits is a pure function in `plan.js`,
`seatSpots(table)`, which returns points relative to the table's centre, and
`tableSize(table)` gives its footprint. `main.js` draws what they return; today
the ring maths lives in `main.js`, so it moves.

### Turning a table

A **Table** can be turned in 45° steps (0, 45, 90, 135; a turn of 180 looks the
same). One button in the sheet: each tap adds 45°. The seats turn with it.
Dragging a turned table works as now: it moves by its centre.

### Room features (cut first if over budget)

A **Room feature** is a labelled shape on the **Floor plan** that holds no
**Seats**: dance floor, stage, bar, buffet, entrance, or a name the **Couple**
types. It is a rectangle with a name and a size in grid cells, drawn behind
the tables, moved by drag like a table and edited in its own small sheet
(name, width, height, delete). "Add" in the floor plan's toolbar offers Table
or Room feature. (Built in #18 as "Add room feature" in the Menu instead, so
the phone toolbar keeps three buttons; x, y is the top left corner.)

### Data

```
Table        { id, name, x, y, shape: "round"|"long"|"square"|"head",
               turn: 0|45|90|135, seats: [Seat] }
RoomFeature  { id, name, x, y, width, height }
Plan         { version: 2, …, tables, roomFeatures: [RoomFeature] }
```

The **Plan** and **Plan file** go to version 2. Opening a version 1 plan or
file fills in `shape: "round"`, `turn: 0` and `roomFeatures: []`, so nothing
already entered changes. An app still on version 1 refuses a version 2 file
(the MVP already does this, with a message to update the app).

### Scopes, riskiest first

1. **Shapes.** `shape` on Table, `seatSpots` and `tableSize` in `plan.js`,
   plan and file version 2 with the version 1 upgrade, shape buttons in the
   Edit table sheet, footprint used by "Add table" spacing and the
   `viewBox` fit. Done check: a unit test that a version 1 file opens as
   round tables with every guest in the same seat, a unit test per shape that
   no two seats overlap at 1 and 20 seats, and an e2e that switches a seated
   table to Long and finds the same guests in the same seats.
2. **Turning.** `turn` on Table, rotation in `seatSpots`, the turn button,
   drag and drop onto seats of a turned table. Done check: e2e drops a guest
   on a chosen seat of a Long table turned 90° and they land in that seat.
3. **Room features.** `roomFeatures` on Plan, add, move, resize, rename,
   delete, drawn behind tables. Done check: unit tests for each rule; e2e
   adds a dance floor, drags it, reloads and finds it where it was left.

## Rabbit holes

- **Long tables overlap their neighbours.** "Add table" spaces tables 5 grid
  cells apart, which suits rounds of up to 20. A 20-seat long table is far
  longer. → `nextTableSpot` uses `tableSize`, so a free spot is one the new
  table's footprint doesn't touch. Overlap from the **Couple** dragging is
  allowed (they may want tables pushed together), not prevented.
- **Hit-testing seats on turned tables.** Drag already uses
  `document.elementFromPoint` on the drawn seat circles, so a rotated group's
  seats are still hit-tested by the browser. → Draw the turn as an SVG
  `rotate()` on the table's group; no maths in the drop path. Spike it in the
  first session of scope 2.
- **Text upside down on a turned table.** → Keep the name and counts
  unturned: rotate only the table outline and its seats, not the labels.
- **Version 2 plan files reach a phone still on version 1.** Both phones
  update from Pages on their next launch with a connection, but a file sent
  before that is refused. → Accepted; the refusal message already says to
  update the app. Note it in the release.
- **20 long tables legible on a phone.** → Check on the iPhone as part of
  done; the `viewBox` already grows to fit.
- **Free-form shapes (ovals, U-shapes, custom sizes).** → Cut, see No-gos.

## No-gos

- Custom table sizes or free rotation: four shapes and 45° steps only.
- Ovals, U-shapes, serpentine, cocktail tables, or tables pushed into one.
- Seats on the ends of long tables.
- Drawing walls, the room outline, or importing a venue's floor plan image.
- Pinch zoom (still only if a spike shows 20 tables don't fit).
- Anything that changes seating rules: who can sit where, counts, **Backup
  guests** and **RSVPs** work as now.

## Done means

- `scripts/check` green on the branch, with the tests named in each scope.
- On Jeb's partner's iPhone, after the deploy: a mix of round, long and head
  tables, one turned, a dance floor, 150 **Invited** guests seated, reads
  clearly in both orientations, and a **Plan file** from the old version
  opens with nothing lost.

## Bet

- Decision: bet by Jeb, 2026-12-09 ("resume the rest of the plans work"), built beside live sync.
- Budget: 3 scopes; sequence: shapes, turning, room features.
- Circuit breaker: done means the checks above; trips if a fourth scope is
  needed, a scope is still uphill after 2 sessions, or room features would
  push past 3 scopes (then cut them, don't extend).
- Spikes: SVG `rotate()` with `elementFromPoint` drop on iPhone Safari
  (scope 2, first session).
- Lead times: none. Builds after PR #13 merges, since it changes the same
  files.
