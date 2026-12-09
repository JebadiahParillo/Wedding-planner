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
