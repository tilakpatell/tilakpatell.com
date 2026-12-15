# The Destroyer’s decks to the owner’s bar

2026-12-15, `src/runtime/imperial/` (the map’s entry: `docs/architecture/runtime.md`; the criteria and numbers: `docs/superpowers/evidence/destroyer-decks-alive/README.md`). The bridge is on the shared deck modules. Left, in order:

- The bridge’s sheet on the owner’s desktop at Ultra 3,840 px and Low, and its frame time: six area lights tripled a software frame, so a real chip’s number decides whether the banks stay six.
- The windows from the map’s flight: the galaxy’s boarding link now names its system (`&at=<system>`) and the bridge’s windows and sunlight show that system’s world and sun (`outsideOf`); the map’s lift (`aboard/ShipLift.jsx`) does not yet say where the flown ship is, so from flight the windows still show the tour’s standing orbit. The world beyond the glass is drawn by the bridge’s own shader in the system’s colours, not yet by the galaxy’s own body (`bodies.js`’s `buildBody`), and the glass has no reflection of the room.
- The hangar’s sheet on the owner’s desktop. Its lamps are fittings now and its blue veil is off; still to build: the launch aperture’s space from `outsideState.js` (it paints its own blue world), battle lamps at its red wall lamps, the field’s glow, a fighter being serviced, a control room, its consoles on `deckDisplays.js`.
- The corridor’s sheet on the owner’s desktop, and its frame time with 25 lights (6 area, 19 point). Its walls are lit, dressed steel now; still to build: its two hatch views are dark (9% of the frame under 6: no fitting lights the recess), doors that open, lifts that move, its lamp faces on the alarm.
- Crew by the living cast’s rules (the owner’s officer and trooper models under `public/models/galaxy/bf2017/crew/`), at the pits’ consoles and walking the passages; animation through the on-foot lane’s animator.
- A gunnery station’s room, and `gunnery` listed in `deckStations.js` once it stands.
- The map’s `aboard/` scene on the same modules.
- From the command walk the bow lies under the sill: at true size it is 12° below level and seen only from the glass. A decision for the owner if he wants it in the walk’s first view.
