# The Destroyer’s bridge, grey under its own fittings, the bow beyond the glass

**The Destroyer’s bridge** (2026-12-15, `claude/destroyer-decks-bridge`). `src/runtime/imperial/bridge.js` on seven modules the walked rooms now share (`deckSurface.js`, `deckLamps.js`, `deckDisplays.js`, `shipState.js`, `outsideState.js`, `deckStations.js`, `bow.js`; 34 tests): the map’s entry is in `docs/architecture/runtime.md`.

- **Looked at first.** `main`’s bridge was a blue room: blue cast 0.49 to 0.61 on the frame below the HUD, wall metal with no relief, seven point lights with no fitting, a painted wedge for the hull, static screens.
- **Material.** Every metal takes the room’s scanned plate as relief, varying roughness and wear at a boot’s and a hand’s height; the paints are greys, the colour is the lamps’.
- **Light.** One table of fittings: six overhead banks as area lights their own size, the consoles’ glow, the door’s lamp, three battle lamps. No light without a fitting; the beams in the air come from the same rows.
- **State.** The consoles print the capital lane’s ship (helm, systems, batteries, bay), and the lamps drop to red on its alarm. The capital lane hands its ship in with `setShip`.
- **Outside.** The fleet’s 1,600 m hull stands round the room at true size through `loadDestroyer`, so the bow is beyond the glass; the stars, the world and the sunlight stand where `outsideState.js` says the ship is.
- **Measured** (Low, software GL): cast to about 0.21, detail 8.3 to 11.5 up to 12 to 18; the numbers, the pass criteria and the cost are in `docs/superpowers/evidence/destroyer-decks-alive/README.md`.
