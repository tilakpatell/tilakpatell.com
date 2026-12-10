# The nav map draws only what changed, and stays JavaScript

## Context

The owner, 2026-12-08: “The current map in the universe is laggy when we open it and stuff probably due to how much it renders. Can you see if we can use rust or something to make it faster and also to make it less cluttered as there is a lot going on”. Its look, and the skin’s colours on the chart, are [the nav map wears the HUD’s skin](2026-12-09-the-nav-map-wears-the-hud.md); this is its speed.

Measured on `main` ([the numbers](../superpowers/evidence/navmap-speed/README.md)): held open and left alone, the map read where() four times a second, and each reading, a new object whatever it said, laid every name out again (two or three placings, each measured in the browser’s own type) and painted the whole stage, its sky too (a gradient, a haze 1.7 times the stage’s size and three layers of tiled stars, forty-odd big images); every opening made a new WebGL context for the 3D ship and compiled its shaders; seven animations ran for as long as it was open, three of them through a filter. The [2026-12-07 research](../research/2026-12-07-rust-for-speed.md) found that WebAssembly reaches none of the DOM, React or the canvas, which is where this cost is.

## Decision

The map stays JavaScript and does less. where() is taken only when it says something the map shows (`chart/whereKey.js`); the layout is a memo of what it’s made from, the ship by its pose and the course by where it goes; the stage is painted for a new layout or a new ink only, the ink read as the map opens and again as the skin or the dress changes (`chart/useChartInk.js`), and the sky kept on a sheet of its own; the page keeps one 3D ship view (`shipView.js`’s `keptShipView`); the ping, the sight, the dot where you are and the ship’s ride play as the map opens and then rest, the engines flicker under way only, and the moving course has no glow filter.

## Consequences

Held open, the map costs about a third of the main thread it did, and its own script about a quarter; a second opening skips the ship’s compile, the chart up in under two seconds on the software GL, not two and a half to three and a half. The first opening is still mostly the flight menu’s still of the 3D view behind it and the ship view’s first compile, its own script halved, left for the menu’s lane (the hand-off’s “Left”). The 3D ship goes in with the chart: put in a frame later, the chart came up later, not sooner. A layout input added to `NavChart.jsx` has to go in its memo’s list, or the chart keeps the old layout for it. A skin changed by anything but `data-hud-skin` or the menu’s `data-dress` is taken up at the next opening, not at once.

## Revisit when

The still behind the menu is made another way (measure the first opening again); the map gains something that moves on its own, which would need its own frame and not the layout’s; or a measure on a real graphics card says the first opening is the map’s and not the menu’s.
