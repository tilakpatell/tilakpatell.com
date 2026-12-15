# A ship’s decks are a station the dock walks

## Context

The owner asked (2026-12-14) to fly the Imperial Star Destroyer as Vader and to “walk inside the ship”, the ship “like the other playable vehicles”, with no one-off path beside the systems the site has. The universe map already walks an inside: a station’s rooms, by `places/dockScene.js` on the rooms library (`src/lib/rooms/`: layout, walker, doors, stream), with the ship’s lead as the figure, the camera behind them, the lamps’ pool, the reflections, the prompts, the keys, a controller and touch. About eighty places in `universe/scene.js` drive it. What it did not have was a way into an inside that is not a station on the map: every dock began by flying into a mouth, and lent the ship to a lift and a pad. The nearest other precedent, the Falcon’s explorer, is a viewer on a page of its own: fixed camera stations, no figure, no walking.

Three ways were open: a second walker beside the dock for ships; the Falcon’s way, a page of its own; or a third kind of inside in the dock.

## Decision

A ship’s decks are a station of type `ship`, in the rooms library’s format, and the dock walks them. `dockStates.js`’s `boarding` starts at the lift with no run in, and the rise ends flying, with no vent or launch. In `dockScene.js` the lift is the turbolift’s car with whoever walks stood in it; no ship is lent, since you are in it; where you step out and where E takes you back up is the turbolift’s door. The change of place goes through the dock’s own black both ways. The decks themselves are `src/components/universe/aboard/`, fetched when first gone down to.

## Consequences

- Everything the dock does for a station it does aboard, with nothing written twice: the walker and its doors, the lead’s figure and clips, the chase camera and the eyes’ view, the lamps handed to the nearest, a controller, touch, less motion, the prompt and its tap.
- The map’s scene gains one key (L, “Go below”) and no second state: while you are below it is docked, as in a station, so the flight holds where it was.
- `dockScene.js` gains a branch a place where a station’s ship stood (the lend, the pad’s solid, the lift’s shot). They are few and marked `own`; a second ship with decks adds a plan to `aboard/` and a row to `DECKS`, not a branch.
- The flight does not go on while you walk: nothing can hit the ship you left. A ship that is attacked while its captain is below would need the map stepped under the dock, which no dock does today.
- The decks are built from one kit as it came ([the kit](../assets/venator-corridor.md)), a Republic cruiser’s corridor, on the owner’s word; an Imperial grade over it is his to ask for.

## Revisit when

A second ship gets decks and wants something the station format cannot say (a deck that moves, a view out to the map as it is); or the owner wants the fight to go on while he is below.
