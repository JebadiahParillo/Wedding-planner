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
