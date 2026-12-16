# Bench the hangar’s shadow at the hangar’s size

The bench draws every subject one unit long, and the hangar’s path (`shipStage.js` through `joinPicture`) fits its shadow to the dock in metres (`SPAN.dock`), so a texel of its map is wider than the close look the `edge` case takes: it shows no edge there, and is left out of `edge` and the cast shadows. Draw the hangar’s cases at a ship’s true size (the stage scaled to the dock, the reference’s with it) so its shadow is measured as a visitor sees it.
