# Astra's ground reads the same whatever was asked before it

16 Dec 2026, on the way to every switch on (#3177).

With `plates`, `drainage` and `streams` on together, a point of a wet world read two heights: 42 m apart at the dot-matrix patch's `rawHeight(600, -400)`, asked twice. A stream's cut builds the nodes it needs by asking the ground, inside the outer ask; each inner ask reset `terrain.js`'s module-level `groundBank`, and the outer ask then took the last node's bank for its own (and so did the river network's first build). In `streams.js`, a node's `parentBank` was summed in a shared variable that the nodes built under it overwrote. A first ask at a place built its nodes and read one ground; a second found them and read another.

Fixed: the inner asks put the outer ask's bank back and hand theirs to the node; `groundAt` sums its bank in a local. Held by `src/astra/tests/streams.mjs` ("The world's height at a point does not depend on what was asked before it, with plates and relief on too"), red before the fix (2,070.76 m then 2,073.94 m), green after. No height moves with any of the three off.
