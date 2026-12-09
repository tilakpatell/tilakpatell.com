# The nav map wears the menu’s colours and draws only what changed

## Context

The owner, 2026-12-08: “The current map in the universe is laggy when we open it and stuff probably due to how much it renders. Can you see if we can use rust or something to make it faster and also to make it less cluttered as there is a lot going on and ux wise is pretty terrible. Also since the background is bright blue it sometimes doesn’t match certain themes.”

Measured on `main` ([the numbers](../superpowers/evidence/navmap-speed/README.md)): held open and left alone, the map read where() four times a second and did the whole layout and a full painting of the stage each time, whatever had changed; every opening made a new WebGL context for the 3D ship and compiled its shaders again; the sky (a gradient, a haze 1.7 times the stage and three layers of tiled stars) was painted again for every name, pick and hover; seven animations ran for as long as it was open, three of them through a filter. The chart was navigation’s blue (`paint.js`’s `INK`) under the Falcon’s amber, the cruiser’s green and every world’s skin. The [2026-12-07 research](../research/2026-12-07-rust-for-speed.md) had found that WebAssembly reaches none of the DOM, React or the canvas, where this cost is.

## Decision

The map stays JavaScript and does less. where() is dropped when it says what the map already shows (`chart/whereKey.js`); the layout is a memo of what it’s made from; the stage is painted for a new layout or new colours only, and its sky kept on a sheet of its own; the page keeps one 3D ship view (`shipView.js`’s `keptShipView`); the animations play as the map opens and then rest. The chart takes two colours from the HUD round it (navmap.css’s `--chart-accent` and `--chart-ground`: the menu’s dress in the Map tab, the skin in the dialog of its own, the house’s blue with neither), and `chart/ink.js` makes its ground, grid, words and glow of them, the ground always as dark as space and the lines quietened toward grey. The places’ colours, the pilots’ green and the ambers stay as they were.

## Consequences

The map held open costs about half the main thread it did, and a second opening skips the ship’s compile. The first opening is still mostly the menu’s still of the 3D view and the first compile, which this leaves alone. The chart reads as part of each menu, and the house’s menu, gold over a dark navy, now has a warm grid too. A new dress or skin colours the chart with no change here; one whose accent is dark has its lines lifted toward white so the words still read. This is the owner’s say on the nav map’s look, which the hand-off had kept to its words.

## Revisit when

A dress or a skin wants a chart in colours of its own, not its accent’s; the still behind the menu is made some other way (then measure the first opening again); or a place’s own colour stops reading on a dress’s ground.
