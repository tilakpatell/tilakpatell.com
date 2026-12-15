# Capital-ship gunnery wired to a scene

2026-12-15, `src/lib/capital/` (`batteries.js`, `bolts.js`, `orders.js`; the map’s entry is in `docs/architecture/universe-fight.md`). The rules are in and tested; nothing reads them yet.

- Every control and every crew member goes through `orders.js`’s `order`: the player’s keys, pad and touch at a station, and the bridge officer’s choices (the deck session’s crew, #2684), so the two drive one ship; the scene steps it with `stepShip` once a frame.
- From the gunnery station, the battery taken by hand is laid from its own mount and arc (`inArc`), fires when `canFire` says so and shows its reload and heat in the world where it can; the lead’s mark (`lead`) is the gunner’s only help.
- The ship’s other batteries fire on the command station’s chosen target under their own control, a few batteries a frame (time-sliced), and point-defence only at fighters.
- Bolts are drawn together, one instanced draw a kind, and each carries a light from the pool the flight already has.
- A hull’s own battery table from its model takes over from `layoutFor` where the model gives one.
- Touch on a supported tablet; phones stay on the Classic site. Multiplayer: what a remote pilot sees of another’s bolts goes through the existing shot messages.
