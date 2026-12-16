# The Destroyer’s bridge, lit by its own fittings, the bow beyond the glass

**The Destroyer’s bridge** (2026-12-15, `claude/destroyer-decks-bridge`). `src/runtime/imperial/bridge.js` on the modules the walked rooms now share (`deckSurface.js`, `deckLamps.js`, `shipState.js`, `outsideState.js`, `deckStations.js`, `bow.js`; `deckDisplays.js` is written and tested and drawn nowhere yet): the map’s entry is in `docs/architecture/runtime.md`.

The room is the owner’s own (`1e5df38f`), and stays as he made it: its shapes, its paints, its lamp and sun colours, its four console scopes, its glows and red tells, its views. What changed is around them:

- **Material.** Every metal takes the room’s scanned plate as relief in its normal, a roughness that varies and wear at a boot’s and a hand’s height (before: the scan moved the roughness alone).
- **Light.** Seven point lights hung in mid-air with no fitting are replaced by lights at the room’s own fittings, from one table: its six overhead banks as area lights their own size in the room’s lamp colour, the consoles’ glow, the door’s lamp, three red lamps on the trunk that light only on the ship’s alarm. The banks’ beams in the air come from the same rows.
- **State.** The lamps drop and the red lamps pulse on the alarm of the capital lane’s ship (`setShip`).
- **Outside.** The painted wedge that stood for the hull in the windows’ shader gives way to the owner’s own 1,600 m hull model at true size (`loadDestroyer`). The world and the stars are his as drawn while the ship stands in the tour’s orbit; boarded from the galaxy (`&at=<system>`), they are that system’s.
- **Added, for him to refuse:** a fifth view, “At the glass”, where the bow is in sight; `deckDisplays.js`’s four boards of the ship’s state, on no screen until he says which.
- **Measured.** The numbers taken before his paints and lamp colour were put back are in `docs/superpowers/evidence/destroyer-decks-alive/README.md`, marked as such.
