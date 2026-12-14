# A lamp that moves or pulses is a row on the station’s clock, and the scene gives no light of its own

## Context

[The fixed pool](2026-12-13-a-stations-lamps-are-a-fixed-pool-handed-to-the-nearest.md) left this open in its “Revisit when”: a station needs a light that moves or flickers. The hand-off named four (`docs/superpowers/HANDOFF-home-insides.md`, “The light, what F3 left”): Projects’ crane lamp running on its rails and its welders’ arcs; the Terminal’s core, red while down and green once its breakers are in, its pulse falling down the column; Contact’s dish beacon, its beam coming in through the glass. Rows were still, so each was the scene’s unlit glow.

Two ways were weighed. **A slot of the pool a scene may take**: a light handed to the scene to place and colour itself, out of `pickLamps`, so a station with no such scene pays for a light it never uses, and the scene’s light is never weighed against the rows near you. **A row that moves or pulses**: the row says how, on the station’s clock, and is handed out by `pickLamps` as any row is. The four cases need only a place, a colour and a strength a frame, which a row can say; nothing in them needs a light that belongs to no lamp.

## Decision

- **A row, not a slot.** A row of `lights` may carry a `path` (`(t, said, calm) → { at?, to?, k? }`: where it is at the station’s clock and how much of its light shows), a `pulse` (`{ period, depth, shape, phase }`: its strength times `1 + depth · wave`, the wave a sine or a flicker) and a `flag` with `off` (the row as written while the scene says 1, as `off` says while 0, mixed between). `places/homeLights.js`’s `lampNow` makes it what it is at `t`. The pool’s size and its lights never change: a lamp that moves is one of the rows `pickLamps` hands the same lights to, by where it is, so nothing is added, taken, shown or hidden and no shader is made again.
- **Which lamps the pool takes is where they are alone.** A lamp dark for now (an arc not struck, a beam pointed away) keeps its place by distance, so no other lamp is seen to jump in or out as it comes and goes.
- **The scene says, the row reads.** A station’s scene gains `lit()` (its clock `t`, a flag, a carrier’s place), passed through `places/homeDress.js` to `places/homeLamps.js` each frame by `places/dockScene.js`. A path that is pure in the station’s file (Contact’s beacon, from `home/contact.js`’s `beaconAt`) needs only the clock.
- **Less motion holds a pulse at its mean** (its own strength); a lamp still moves with what carries it.
- **A moving lamp’s look goes with it**, a mesh a part with its own materials so its colour follows the light; on low its cone and pool are left off. A spot that turns draws its own look or none (`lightProblems` says so). All four cases draw none: their scenes already do.
- Proved in `proofs/Proofs/HomeLights.lean` (`flicker_abs_le`, `pulse_bounds`, `pulse_calm`, `shine_bounds`) and `proofs/Proofs/HomeTerminal.lean` (`pulseLamp`’s height and strength).

## Consequences

- The four cases are rows in their stations’ `lights`: the crane’s spot on the trolley’s lens, a welder’s point at each arc’s tip flickering while it is struck, the core’s point red to green, breathing and going down the column with each pulse, and a narrow spot along the beacon’s beam onto the hall’s floor.
- Two rows at one place share a light on a level with one to spare, and on low neither may light: the Terminal’s glow and its pulse are one row for that reason.
- A station whose scene says nothing gets its rows as written (a flag nobody says is 1, a path that reads nothing stays put).
- A scene that wanted a light of its own with no lamp (a muzzle flash, a lightning strike) has none: it is a row with a `k`.

## Revisit when

- A scene needs a light no row can say: one that appears where no lamp stands, or more lights at once than its room’s rows.
- A real chip shows the moving lamps’ frame dearer than the still ones’.
