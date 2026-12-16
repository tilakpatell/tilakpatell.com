# The Destroyer’s button rows are gone

**The Destroyer’s button rows are gone** (2026-12-16, `claude/destroyer-no-button-rows`). The owner: “make sure the inside is walkable not like we click a button and it takes us there and ugly box UI”. The tour’s HUD had a row of nine room buttons, a row of three station buttons and a row of each room’s views, every one a jump. They are out of `src/runtime/imperial/Interior.jsx`: the ship is walked, her decks are reached by the lift, and a station is taken where it stands.

- So that no room is lost with its button, flight control is the lift’s fourth stop, at the booth’s own hatch 9.4 m over the flight deck (`shipPlan.js`’s `LIFTS.tower`, `liftCar.js`’s `DECKS`; the panel has four rows). From the flight deck it is the car’s shortest ride, 14.5 m in 4.8 s, eased so it is at rest when the door opens.
- The hull seen from outside is no place in the ship: O (a touch button beside the switch) shows it, and E goes back aboard where the walker stood.
- The helm’s attacks, the command deck’s plan and the one prompt stay.
- `scripts/imperial-tour-check.mjs` places a room’s views by the dev hook now, and it and `scripts/capital-check.mjs` (the capital lane’s: its one line that waited on a view button) wait on the tour’s `data-ready`; both still work on a checkout that has the buttons.

`node scripts/imperial-walk-check.mjs`, Low in software: no button of a room, a station or a view on the screen; the whole walk from the bridge to the flight deck by the lift; then “Ride to flight control” from the panel’s third row, out by the hatch at 1.89 m over the booth’s deck; O to the outside, “Go aboard”, and back at the same place.

Not seen on a real GPU. The deck schematic is left: `left/universe/the-destroyer-walked-as-one-ship.md`.
