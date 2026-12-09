---
summary: Drag-to-seat uses Pointer Events with pointer capture, not the HTML5 drag-and-drop API.
---
# Pointer Events for drag, not HTML5 drag and drop

Dragging a name onto a seat and moving tables use Pointer Events
(`pointerdown`, `pointermove`, `pointerup`, `setPointerCapture`) with
`touch-action: none` on what can be dragged, and find the drop target with
`document.elementFromPoint`. HTML5 drag and drop only works on iPhone from
iOS 15, starts with a long press and gives no control over what is dragged;
a reader who expects `draggable="true"` should know it was rejected on purpose.
If drag fails the spike on Jeb's iPhone, seating falls back to tap a name,
then tap a table (the pitch's alternative 2).

Update 2026-12-09, after Jeb's first phone test ("dragging doesn't seem to
work"): name chips use `touch-action: pan-y`, so a finger moving up or down
the People panel scrolls it and a finger moving sideways pulls the name out
(the floor plan is to the left). Once a drag has started, a non-passive
`touchmove` listener calls `preventDefault()`, because iOS can otherwise
start a scroll inside the panel and cancel the pointer. The Guest sheet's
Table picker is the no-drag way to seat someone.
