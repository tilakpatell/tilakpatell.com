// cruiser.js on the node renderer: the same cruiser, the same exports
// (prefetch, and build({ rich, coarse }) → the same result) via
// ./cruiserCore.js, with node materials and TSL shaders (./cruiserNodesParts.js
// and ./cruiserNodesFlume.js).

import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from 'three/webgpu';
import { createMeshyCast } from '../../rickmorty/portal/meshyCastNodes';
import { glowSprite, painted, roundedBox, screen, tubeAlong } from '../kitNodes';
import { cel, domeMaterial, drawnSkin, duskSky, ink, portalDisc } from './cruiserNodesParts';
import { flumeLook, windowGlow } from './cruiserNodesFlume';
import { buildCruiser, prefetchCruiser } from './cruiserCore';

const basic = (o) => new MeshBasicNodeMaterial(o);

const BACKEND = {
  Standard: MeshStandardNodeMaterial,
  basic,
  cel,
  drawnSkin,
  ink,
  domeMaterial,
  kit: { painted, roundedBox, screen, tubeAlong, glowSprite },
  createMeshyCast,
  portalDisc,
  streetExtra: () => ({ sky: duskSky(), lit: windowGlow, basic }),
  flumeLook,
};

export function prefetch() {
  return prefetchCruiser();
}

export async function build(opts) {
  return buildCruiser(opts, BACKEND);
}
