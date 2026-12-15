# The Destroyer’s decks to the owner’s bar

2026-12-15, `src/runtime/imperial/` (the map’s entry: `docs/architecture/runtime.md`; the criteria and numbers: `docs/superpowers/evidence/destroyer-decks-alive/README.md`). The bridge is on the shared deck modules. Left, in order (the rooms are the owner’s own: their shapes, colours and designs stay as made, and the work goes round them):

- For the owner to say: which screens, if any, may print the ship’s live state (`deckDisplays.js` is ready and on none), and whether the corridor’s walls may leave his hand-written lit shader for a lit material (#2747 is held on that).

- The bridge’s sheet on the owner’s desktop at Ultra 3,840 px and Low, and its frame time: six area lights tripled a software frame, so a real chip’s number decides whether the banks stay six.
- The windows from the map’s flight: the galaxy’s boarding link now names its system (`&at=<system>`) and the bridge’s windows and sunlight show that system’s world and sun (`outsideOf`); the map’s lift (`aboard/ShipLift.jsx`) does not yet say where the flown ship is, so from flight the windows still show the tour’s standing orbit. The world beyond the glass is drawn by the bridge’s own shader in the system’s colours, not yet by the galaxy’s own body (`bodies.js`’s `buildBody`), and the glass has no reflection of the room.
- The hangar on the same modules: its blue veil off (floor 19 to 26), its strips as fittings, the field, a fighter being serviced, a control room.
- The corridors and lifts: the walls off their hand-written lit shader onto standard materials dressed by `deckSurface.js` (detail 2.3 to 6.5 today), doors that open, lifts that move.
- Crew: the bridge, the passage and the flight deck have theirs (fourteen, standing and walking). Left: crew seated at the pits’ consoles once a seated clip exists (asked of the owner’s desktop as a `motion` job; shipping a generated clip is his call), the two pit officers’ stance looked at on the desktop’s angles (they read as leaning in the one software frame), the officer’s hair at Low’s lighter cut (pale stripes close up), crew standing aside for the visitor, the officers’ hand signals.
- A gunnery station’s room, and `gunnery` listed in `deckStations.js` once it stands.
- The map’s `aboard/` scene on the same modules.
- From the command walk the bow lies under the sill: at true size it is 12° below level and seen only from the glass. A decision for the owner if he wants it in the walk’s first view.
