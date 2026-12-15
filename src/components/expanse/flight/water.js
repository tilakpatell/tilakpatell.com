// A planet's water: one wide sheet at its level (the sites' own: Scarif's sea
// at 0, Mustafar's lava at 2.5, Dagobah's swamp), following the ship so it
// always reaches the fog. Sea and lake catch the sun (smooth, a little
// see-through over the shallows); swamp is murky; lava glows. Its colour leans
// on the planet's palette; a generated planet's is its own.
//
// A sea or a lake, an authored world's or a generated planet's, is the spectral sea
// (./ocean/seaSurface.js): waves from its own wind on every level, Low and a touch screen included,
// at the size ./ocean/levels.js gives each. Its sheet follows the ship in whole cells of its grid.
// Lava on a generated planet is the liquid's own (./liquidSurface.js, High and Ultra). A swamp, and
// lava elsewhere, is a plain sheet, snapped to whole kilometres. A generated sea's shore foam is the ground's own (./shore.js), which
// still reads the old wave tile (./waveMap.js) at TILE metres, drifting by DRIFT.
//
//   createWater(scene, spec, { tier, touch, switches }?) → { mesh, sea, place(ship, at, t?, weathering?), dispose() } | null (no water)

import * as THREE from 'three';
import { WATER_LOOKS as LOOKS } from '../../../lib/land/flight/planetTables';
import { liquidSurface } from './liquidSurface';
import { oceanLevel } from './ocean/levels';
import { seaSurface } from './ocean/seaSurface';
import { seaSwitches } from './ocean/switches';

const SNAP = 1000;
// (the shore's wave tile's metres, and its drift in tiles a second: ./shore.js)
export const TILE = 40;
export const DRIFT = [0.004, 0.0027];
// how many of its grid's cells the sea's sheet moves at a time
export const SEA_SNAP = 4;

// (a touch screen: a tablet, drawn a level lighter; the phone never flies)
export const touchScreen = () =>
  typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches;

export function createWater(scene, spec, { tier = 'mid', touch = touchScreen(), switches = seaSwitches() } = {}) {
  const w = spec.water;
  const look = w && LOOKS[w.kind];
  if (!look) return null;
  const rich = !touch && (tier === 'high' || tier === 'ultra');
  const size = rich && spec.astra ? 80000 : 60000; // m, beyond the fog even at a 500 m snap offset
  // (a generated sea of its own, lib/space/variety.js's `sea`: its shallows' colour, its glint by its
  // chop, its clarity; only a sea or lake's, never lava's or a swamp's)
  const own = w.kind === 'sea' || w.kind === 'lake';
  const opacity = (own && w.clear) || look.opacity;
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color((own && w.shallow) || w.colour || look.color).lerp(new THREE.Color(spec.palette.accent), 0.15),
    roughness: (own && w.rough) || look.roughness,
    metalness: 0,
    transparent: opacity < 1,
    opacity,
    ...(look.glow ? { emissive: new THREE.Color(look.glow), emissiveIntensity: 0.9 } : {}),
  });
  material.name = `flight-water-${w.kind}`;
  if (spec.round) material.defines.HOUSE_RADIAL_FOG = 1;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = 'flight-water';
  // (drawn after the ground, so the shallows show what's under them)
  mesh.renderOrder = 1;
  const generated = Boolean(spec.round || spec.astra);
  const level = oceanLevel(tier, touch);
  // (every sea and lake the site draws: a generated planet's and an authored world's alike)
  const sea = own ? seaSurface(scene, spec, mesh, size, level, { switches }) : null;
  const liquid = !sea && rich && generated && w.kind === 'lava' ? liquidSurface(scene, spec, mesh) : null;
  const snap = sea ? level.cell * SEA_SNAP : SNAP;
  scene.add(mesh);
  return {
    mesh,
    sea,
    place(ship, at, t = 0, weathering) {
      const x = Math.round(ship.x / snap) * snap, z = Math.round(ship.z / snap) * snap;
      mesh.position.set(x - at[0], w.level - at[1], z - at[2]);
      sea?.place(ship, x, z, t, spec.astra && weathering);
      liquid?.place(ship, x, z, t);
    },
    dispose() {
      sea?.dispose();
      liquid?.dispose();
      scene.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
