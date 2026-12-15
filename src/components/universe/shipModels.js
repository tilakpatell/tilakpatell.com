// The ships you can fly round the universe map (./shipModelsCore.js says
// what they are and how they're built), in livery.js's paint (and its parts
// in lib/three/ink.js's line, on a ship the show draws): GLSL, for the
// worlds on WebGLRenderer. ./shipModelsNodes.js is the same on the node
// renderer.
//
// buildShip(kind, textures, { build }) → the ship (shipModelsCore.js)

import { inkHull } from '../../lib/three/ink';
import { createLivery } from './livery';
import { buildShipWith } from './shipModelsCore';

export { BUILT, CREW_INK, DESTROYER_ENGINES, DESTROYER_HULL, ENGINES, LENGTH, SHIP_MODELS, shipLength } from './shipModelsCore';

export const buildShip = (kind, T, opts) => buildShipWith(createLivery, kind, T, opts, inkHull);
