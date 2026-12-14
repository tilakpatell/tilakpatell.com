// Which ships have decks of their own to walk, and the station each is boarded as: the dock
// (../places/dockScene.js) walks a ship's decks as it walks a station's rooms, gone down to from the
// bridge by turbolift (its `aboard`). Pure, and small: the map's scene reads it while flying; the decks
// themselves (shipDock.js, the kit) are fetched once one is boarded.
//
//   DECKS: { [ship kind]: { name, glow } }
//   aboardOf(kind) → { id, type: 'ship', ship, name, size, colour } | null

export const DECKS = Object.freeze({
  destroyer: Object.freeze({ name: 'Star Destroyer', glow: '#dfe9ff' }),
});

export const aboardOf = (kind) => (Object.hasOwn(DECKS, kind) ? { id: `aboard:${kind}`, type: 'ship', ship: kind, name: DECKS[kind].name, size: 'small', colour: DECKS[kind].glow } : null);
