# A home bay’s landing is carried down the lift, and filmed at the ship’s own size

## Context

A home station’s bay takes a ship in by its speed: a glide, a skid or a crash landing ([the decision](2026-12-12-a-home-bay-takes-a-ship-by-its-speed.md)). The owner, 2026-12-13: “improve the angle sand lighting and animations and stuff for the ship going in and out of the hangar and in the animation idk why theres a ship going down or up animation (in it the ship seems not to crashed hard even if we crashed hard). There are a lot of these edge cases fix them in depth.”

The three landings were filmed frame by frame as they stood, and four things were wrong in them.

- **The lift came from nowhere.** The bay’s caption ended on “Pressurised · Docked” over a ship standing in the bay, and the picture cut through black to the same ship going down a shaft. Nothing in the bay said there was a lift.
- **The lift forgot the landing.** Whatever the landing, the ship on the lift stood square, level and whole on the deck’s middle. A crash that had slewed it round, listing, across the bay was gone.
- **The bay’s shots were measured in map units.** A bay’s mouth is three units across, a ship three tenths of one. The camera that followed a ship in looked down on a speck on a floor; the shot of the doors shutting left a ship that ran deep under the flight panel, out of the picture; and the shots of the doors opening and the launch from deep in the bay had no ship in them at all.
- **Small things beside those.** The skid’s sparks were a hit’s burst thrown every few frames, each larger than the ship, and left behind as the bay went on round the sun; the floor’s pool of light had a hot middle that glared when seen edge on, and the alarm held it amber; “Crash landing” was still on the caption as the ship launched; far places’ names and the sights were drawn over the bay’s walls.

## Decision

The lift is seen from the bay, and what the landing did to the ship goes down it with the ship.

- **A deck lift in the bay’s floor.** As the bay fills, the deck under the ship is ringed in the station’s colour; as the seal ends the ship goes down through it into the dark (`dockStates.js`’s `sink`, `places/bayFx.js`’s well), and the shaft is where it went. Back up, it rises out of the same well before the air is let out. The caption’s last step in is “Lift”.
- **The ship lies on the lift as it stopped in the bay** (`bayEntry.js`’s `restOf` and `liftRest`): off the deck’s middle the way it slid, turned, listing, nose down; a wreck with its hull on the deck, smoke off it and its skid marked across the deck plates. It stays so on its pad. The way back up squares it, by `LEVEL` of the rise, so the launch starts as it always did.
- **Inside a bay, shots are measured in the ship’s size** (`dockRun.js`’s `SHOT.track`, `doors`, `chase`), each naming its own lens (`LENS`): a camera on the deck past where the ship will stop, following it in through a long lens that opens as it comes; then back over it at the doors shutting; the same shot as they open; and out after the ship as it goes. The picture cuts where the shot changes and is not eased across.
- Sparks are the dock’s own, small, thrown along the skid and carried with the bay (`places/skidSparks.js`); the floor’s light is even and takes only the lamps’ flash; the way in is said on the way in; nothing aimed from the ship is drawn while the camera is the dock’s.

## Consequences

- A crash landing reads as one from the mouth to the pad. Nothing a visitor can do changes: every landing still docks and every launch still leaves from the same place.
- The seal is 0.9 seconds longer (4.3 from 3.4), the time the ship takes to go down.
- The well is a dark disc over the model’s floor, not a hole cut in it: it hides the ship passing down, and would not survive a camera under the deck. No shot goes there.
- The ship is not damaged: its shields and hull are as they were, and the lift “repairs” a wreck on the way up for nothing. A crash that cost something would be a different decision.
- A trader’s bay has no deck the code knows of, so none of this plays there.
- Two draws more while a bay is shut on a ship, one while a wreck smokes, one for the marks. Not timed on a real chip: this container draws in software.

## Revisit when

- The bay model gets a real lift, or a floor with a hole in it.
- A hard landing should cost the ship something.
- A real chip shows the long lens’s cut or the smoke costing frames.
