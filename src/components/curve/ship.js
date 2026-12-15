// The ship the Curve is flown in: the visitor's own, the one the map and the
// galaxy fly (crews.js's id, kept on this device as SHIP_KEY), whatever
// crossing brought them in, the Rift, a portal or the way back from a
// landing. A universe gives its own sky and light, never another ship (the
// owner, 2026-12-15: "ships when going into the curve or another universe
// shouldnt change it should still be your character"). Rick's cruiser only
// when no ship has been picked yet, as before one could fly in.
//
// shipOf(stored) → a ship's id

import { parseShip } from '../universe/shared/loading';

export const RICKS = 'cruiser';

export const shipOf = (stored) => parseShip(stored) ?? RICKS;
