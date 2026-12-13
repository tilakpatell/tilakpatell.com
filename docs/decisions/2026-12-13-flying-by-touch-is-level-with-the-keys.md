# Flying by touch is level with the keys: a slide rocker, and the stick nudging a set speed

## Context

A tablet’s touch screen is the only touch the Universe supports (phones keep the Classic site), and its one stick, wherever the left thumb lands, turned the ship and worked the throttle while held. It neither strafed nor held a speed: A and D at Strafe and the Throttle at Set it reached the keys and a controller, not the thumbs, so a tablet pilot flew a lesser ship. The touch grid in the right thumb’s corner (the HUD kit’s `FlightHud`, `thumbs.css`, the quiet grid’s three columns in `quiet.css`) had one free cell, and by touch the speed bar under the deflectors was 4 px tall with no readout at all.

## Decision

Strafing by touch is a slide rocker, ◀ and ▶ held, drawn as one rocker as the nose’s is and beside it, in a row of the grid of its own, over Fire with Boost still in the corner. It is there only while A and D is Strafe, the one setting that is strafing for every hand; at Roll, as it comes, the grid and its measured height are as they were. By touch the setting’s legend reads Side to side and its hint names the rocker. Each half is 56 × 52 px.

At the Throttle’s Set it, the stick’s up and back nudges the set speed as a controller’s left stick does (`setThrottle`’s pad rate, `THROTTLE_SET.pad`): up raises it, the thumb lifted holds it, back lowers it, held back at nothing past `THROTTLE_SET.after` it reverses; the stick’s own throttle is not added on top, and whatever takes the stick off the throttle set (the autopilot, a jump, the guns) lets it go, as for the keys. At Hold W the stick is the throttle while held, as it was. With Drag up and down on Nose the stick has no throttle, so it sets no speed, and the hint says so. Neither path reads which is the default, so the Throttle’s default stays the owner’s call.

By touch the speed bar and its mark are 8 px tall, and while the thumb moves the set the readout over the bar says it, SET and the figure, in the cluster’s own type, the deflectors’ box growing to hold it; once the thumb lifts it goes. The keys and a controller see what they saw.

The galaxy draws the same grid and steers through the same `steerInput`, so it has the same rocker and the same held speed.

## Consequences

`controls.js`’s `setThrottle` takes the touch stick’s up beside the keys and the pad’s, and says `nudging`; `steerInput` takes `strafe`. Both maps’ scenes keep `strafeBtn` and hand the HUD `strafe(way)`; their pages give the grid `controls.strafe` only at Strafe. `scripts/touch-flight-check.mjs` flies it by touch at 1024 × 768 and 744 × 1133 upright and in the galaxy at 1024: no rocker at Roll and the grid’s height as it was; the rocker’s halves a finger’s, in its row, over nothing, the jump and the prompt clear of the grid; SET while the thumb moves the set, inside its box, the bar and mark 8 px, gone once the thumb lifts, the speed held; ▶ and ◀ sliding the ship with its nose held; at Hold W the ship coasting down, never SET.

## Revisit when

The owner makes Set it or Strafe the default, a real tablet finds the rocker in the wrong place for a thumb, or the grid gains another row it must share.
