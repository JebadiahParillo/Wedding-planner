---
summary: Flow charts of what the app does, starting with the walking skeleton's one path through every part.
---
# Flows

The parts and who owns what: the chart in [architecture.md](architecture.md#shape-of-the-system).
Each scope that adds or changes a flow updates its chart here.

## Walking skeleton

The one path the end-to-end test (`e2e/skeleton.spec.js`) takes through
every part: page, plan module, phone storage, share sheet, Files picker and
service worker.

```mermaid
flowchart TD
  open([Open the app]) --> sw{"Service worker<br/>has the app?"}
  sw -- yes --> page["App page draws the plan<br/>from localStorage wp.plan"]
  sw -- "no (first visit)" --> pages["GitHub Pages serves the files;<br/>worker caches them"] --> page
  page --> paste["Paste list: names + category"]
  paste --> planmod["plan.js: pasteGuests, addCategory"]
  page --> addt["Add table"] --> planmod2["plan.js: addTable (8 seats)"]
  page --> drag["Drag a name onto a table<br/>(Pointer Events)"] --> planmod3["plan.js: seatGuest<br/>first empty seat"]
  planmod & planmod2 & planmod3 --> save[("Autosave to wp.plan")]
  save --> page
  page --> share["Share plan"] --> file["plan.js: toPlanFile"] --> sheet["iOS share sheet<br/>(download if it can't share files)"]
  page --> openplan["Open plan"] --> picker["Files picker"] --> check{"plan.js: fromPlanFile<br/>a plan file, not newer?"}
  check -- no --> refuse["Message; nothing changes"]
  check -- yes --> ask{"Replace your plan?"}
  ask -- yes --> prev[("Current plan to wp.previous")] --> save
  ask -- cancel --> page
```

## Seating by drag (#8)

Every drag starts with a press. A press that moves less than 6 px is a tap
(it opens a sheet, see below); anything more is a drag. What the finger
lands on decides the rule in `plan.js`.

```mermaid
flowchart TD
  press([Press]) --> what{"What was pressed?"}
  what -- "name chip in People panel" --> dir{"Finger moves<br/>sideways or up/down?"}
  dir -- "up/down (touch)" --> scroll["People panel scrolls; no drag"]
  dir -- "sideways, or a mouse" --> guest["Drag a Guest<br/>(ghost chip follows the finger)"]
  what -- "Seat holding a Guest" --> guest
  what -- "Table body" --> table["Drag the Table"] --> snap["plan.js: moveTable<br/>snaps to whole grid cells"]
  guest --> drop{"Lifted over?"}
  drop -- "a Seat" --> seatat["plan.js: seatAt<br/>occupied: swap if the Guest came from a Seat,<br/>else its Guest goes back to Unseated"]
  drop -- "a Table, not a Seat" --> seatg["plan.js: seatGuest<br/>first empty Seat; a full Table refuses with a message"]
  drop -- "anywhere else, from a Seat" --> unseat["plan.js: unseatGuest"]
  drop -- "anywhere else, from the panel" --> nothing["Nothing changes"]
  seatat & seatg & unseat & snap --> save[("Autosave to wp.plan")]
```

## Setting up Tables (#9, shapes #16, turning #17)

```mermaid
flowchart TD
  add([Add table]) --> spot["plan.js: nextTableSpot<br/>first spot in rows of four<br/>that no Table's footprint touches"] --> addt["plan.js: addTable (round, 8 Seats)"] --> sheet
  tap([Tap a Table]) --> sheet["Edit table sheet<br/>name, Seats, Shape, who sits where"]
  sheet -- Done --> rules["plan.js: renameTable, setSeatCount, setShape<br/>more Seats: added at the end<br/>fewer: only empty Seats from the end, else a message<br/>Shape: every Guest keeps their Seat"]
  sheet -- "Turn ↻" --> turn["plan.js: turnTable<br/>+45°, 180° wraps to 0°<br/>Seats turn with the Table, labels stay upright"] --> save
  sheet -- "Delete table" --> del["plan.js: deleteTable<br/>its Guests become Unseated"]
  rules & del --> save[("Autosave to wp.plan")] --> draw["main.js draws each Table<br/>from plan.js: tableTop, seatSpots"] --> fit["Floor plan viewBox grows to fit<br/>every Table's footprint (tableSize)"]
```

## Room features (#18)

```mermaid
flowchart TD
  add([Menu: Add room feature]) --> addf["plan.js: addRoomFeature<br/>6x4 Dance floor at the left,<br/>below every Table and room feature"] --> sheet
  tap([Tap a room feature]) --> sheet["Room feature sheet<br/>name, width, height"]
  drag([Drag a room feature]) --> move["plan.js: moveRoomFeature<br/>snaps to whole grid cells"]
  sheet -- Done --> editf["plan.js: editRoomFeature<br/>a name, 1 to 40 cells each way"]
  sheet -- Delete --> del["plan.js: deleteRoomFeature"]
  move & editf & del --> save[("Autosave to wp.plan")] --> draw["Drawn behind the Tables;<br/>viewBox fits it too"]
```

## Guests, Categories and the People panel (#10)

```mermaid
flowchart TD
  panel["People panel<br/>Show: Unseated | All | No RSVP yet<br/>Category filter; '3 unseated of 40'"] --> pl["plan.js: peopleList"]
  newg([+ Guest]) --> gsheet["Guest sheet<br/>name, Category, RSVP, Table or Unseated"]
  tapchip([Tap a name chip or a Seat with a Guest]) --> gsheet
  gsheet -- Done --> grules["plan.js: addGuest / renameGuest,<br/>setCategory, setRsvp; Table picker:<br/>seatGuest or unseatGuest"]
  gsheet -- "Delete guest" --> gdel["plan.js: deleteGuest<br/>empties their Seat, clears them as a Backup guest"]
  menu([Menu → Categories]) --> csheet["Categories sheet"] --> crules["plan.js: addCategory, renameCategory,<br/>recolourCategory, deleteCategory<br/>(its Guests become Uncategorised)"]
  toggle([People button]) --> hide["Panel hides; Floor plan takes the width"]
  grules & gdel & crules --> save[("Autosave to wp.plan")] --> panel
```

## RSVPs and Backup guests (#11)

```mermaid
flowchart TD
  rsvp([Guest sheet: RSVP invited / yes / no]) --> setr["plan.js: setRsvp"]
  backup([Edit table: Backup for seat N]) --> setb["plan.js: setBackup<br/>choices: Unseated Guests not a no (backupChoices)"]
  setr & setb --> save[("Autosave to wp.plan")] --> draw["Draw each Seat with plan.js: shownGuest"]
  draw --> q{"Seat's Guest said no?"}
  q -- no --> g["Shows the Guest"]
  q -- yes --> b{"Backup guest set, Unseated<br/>and not a no?"}
  b -- yes --> bk["Shows the Backup guest (dashed ring)"]
  b -- no --> dn["Shows the Guest, faded with a red ring"]
  g & bk & dn --> counts["plan.js: tableCounts on shown Guests<br/>confirmed = yes, invited = anyone shown"]
  q -- yes --> flag["plan.js: tableFlagged<br/>Table drawn with a red ring"]
```

## Menu: keeping the Plan safe (#12)

```mermaid
flowchart TD
  menu([Menu]) --> last["'Last shared today' / date /<br/>'Never shared. Share the plan to keep a copy.'"]
  menu --> share["Share plan"] --> stamp[("lastExportedAt saved")]
  menu --> open["Open plan"] --> keep[("Current plan to wp.previous")] --> replaced["Opened plan in wp.plan"]
  menu --> restore{"Restore previous plan<br/>(shown only when wp.previous exists)"}
  restore --> swap["plan.js: restorePrevious<br/>swaps wp.plan and wp.previous,<br/>so a second restore undoes it"]
```

## Mac and PC (keyboard and mouse)

The mouse uses the same Pointer Events path as a finger. With a keyboard:

```mermaid
flowchart LR
  tab([Tab]) --> focus["A Table or a name chip"] -- "Enter / Space" --> sheet["Edit table or Guest sheet"]
  sheet -- "Guest sheet: Table picker" --> seat["plan.js: seatGuest / unseatGuest"]
  sheet -- Escape --> closed["Sheet and menu close"]
```

## Live sync (#21 to #25)

Turn on sync on one phone, paste the **Sync link** into Join sync on the
other. After that each phone syncs on every change, on open, on return to
the app and when it comes back online. See [ADR 0004](adr/0004-live-sync-through-a-durable-object-per-plan.md).

```mermaid
flowchart TD
  on["Menu: Turn on sync"] --> mk["sync.js: new id + key"] --> sheet["Sync link sheet<br/>Share link / Copy"]
  mk --> round
  join["Menu: Join sync<br/>paste the link"] --> parse{"sync.js: parseSyncLink<br/>a sync link?"}
  parse -- no --> refuse["Message; nothing changes"]
  parse -- yes --> pull1["GET /sync/id, decrypt"] --> ok{"plan found and<br/>key opens it?"}
  ok -- no --> refuse
  ok -- yes --> prev1[("This phone's plan<br/>to wp.previous")] --> show["Show the shared plan"]
  change["Any change"] --> dirty[("wp.sync dirty")] --> round
  open["Open, return to the app,<br/>back online"] --> round
  live["WebSocket while open:<br/>the other phone pushed rev n"] --> round
  round{"Changes to push?"} -- yes --> push["PUT /sync/id<br/>{ baseRev, encrypted plan }"]
  round -- no --> pull["GET /sync/id"] --> newer{"Newer revision?"}
  newer -- yes --> show
  newer -- no --> done["Status: Synced 2 min ago"]
  push --> rev{"Durable Object:<br/>baseRev current?"}
  rev -- yes --> done
  rev -- "no (409): the other<br/>phone pushed first" --> merge["plan.js: mergePlans(base, mine, theirs)"]
  merge --> prev2[("This phone's plan<br/>to wp.previous")] --> merged["Show the merged plan;<br/>name any clash"] --> dirty
  push -. offline .-> wait["Status: Offline, 3 changes waiting;<br/>retry on open or reconnect"]
  push -. "wrong write token (403)" .-> refused["Status: this phone's link<br/>doesn't match"]
  newlink["Menu: New sync link"] --> del["DELETE /sync/old-id<br/>with the write token"] --> on
  stop["Menu: Stop sync on this phone"] --> off[("wp.sync removed;<br/>plan stays")]
  pull -. "404: link replaced" .-> replaced["Status: ask your partner<br/>for the new link"]
```

How `mergePlans` decides, per **Guest**, **Table**, **Seat** and **Category**,
field by field (so a rename on one phone and an RSVP on the other both stay):

```mermaid
flowchart TD
  f["One field of one Guest, Table,<br/>Seat or Category"] --> del{"Deleted on<br/>either phone?"}
  del -- yes --> gone["Deleted (an edit on the<br/>other phone is a clash)"]
  del -- no --> who{"Changed on which phone?"}
  who -- "one" --> one["That phone's change"]
  who -- "both, differently" --> both["The other phone's change,<br/>already synced; a clash"]
  who -- "neither, or both the same" --> same["Unchanged"]
  gone & one & both & same --> rules["Rules back in place: one Seat per Guest<br/>and per Backup guest (the synced one stays),<br/>nothing points at a deleted Guest or Category,<br/>a Table keeps every filled Seat"]
```

## Names, zoom and the Guest tip (#27)

```mermaid
flowchart TD
  draw["Draw each Seat"] --> name["Shown Guest's name beside the Seat<br/>(cut to 8 letters + …)"]
  zoom([− / + buttons]) --> scale["Floor plan at 1×, 1.5×, 2.25× or 3.4×;<br/>scrolls when bigger; saved in wp.zoom"]
  hover([Mouse over a name chip or Seat]) --> tip["Tip: plan.js guestSummary<br/>'Ann · Her family · RSVP yes'"]
  hold([Finger held still 0.5 s on a name or Seat]) --> tip
  hold --> nosheet["Lifting the finger hides the tip;<br/>no sheet opens"]
```
