// The Star Destroyer's own batteries, for the capital rules: the hull's eight heavy turbolasers where
// the owner's model has them (lib/three/destroyerTurrets.js's HEAVY_BATTERIES: four turret stacks a
// side along the superstructure's flank, `port-1` … `starboard-4`, each firing to its own beam), in
// place of the six lib/capital/batteries.js's layoutFor would guess from the length; the ion guns
// and the point-defence, which the model does not place, stay where layoutFor puts them (two pairs
// of ion guns on the beams, four point-defence guns along the spine).
//
//   destroyerBatteries(length = 1600) → [battery]   createShip's `batteries`

import { createBattery, layoutFor } from '../../../lib/capital/batteries';
import { HEAVY_BATTERIES } from '../../../lib/three/destroyerTurrets';

export const destroyerBatteries = (length = 1600) => [...HEAVY_BATTERIES.map((b) => createBattery({ ...b, at: [...b.at], arc: { ...b.arc } })), ...layoutFor(length, { heavy: 0 })];
