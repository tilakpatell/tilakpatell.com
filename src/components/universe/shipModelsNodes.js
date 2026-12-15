// shipModels.js on the node renderer: the same ships, the same exports, in
// liveryNodes.js's paint (the same uniforms, as node hooks) and inkNodes.js's
// line round a part on a ship the show draws, so a world on
// three's node renderer reaches no GLSL through its ships.
//
// buildShip(kind, textures, { build }) → the ship (shipModelsCore.js)

import { inkHull } from '../../lib/three/inkNodes';
import { createLivery } from './liveryNodes';
import { buildShipWith } from './shipModelsCore';

export { BUILT, CREW_INK, DESTROYER_ENGINES, DESTROYER_HULL, ENGINES, LENGTH, SHIP_MODELS, shipLength } from './shipModelsCore';

export const buildShip = (kind, T, opts) => buildShipWith(createLivery, kind, T, opts, inkHull);
