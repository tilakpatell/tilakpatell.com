// A planet's water: one wide sheet at its level (the sites' own: Scarif's sea
// at 0, Mustafar's lava at 2.5, Dagobah's swamp), following the ship in
// whole kilometres so it always reaches the fog. Sea and lake catch the sun
// (smooth, a little see-through over the shallows); swamp is murky; lava
// glows. Its colour leans on the planet's palette; a generated planet's is its own.
//
// A generated sea with a chop (lib/space/variety.js's `sea`) also wears waves: the shared tiling
// normal map (./waveMap.js) a 40 m tile, its strength the chop, drifting with the scene's time; past
// FOAM_FROM, whitecaps on its crests, in clumps, torn close by. Its shore's foam is the ground's own
// (./shore.js). Never on the low tier or a touch screen, nor on the fifty's or a site's water.
//
//   createWater(scene, spec, { tier, touch }?) → { place(ship, at, t?, weathering?), dispose() } | null (no water)

import * as THREE from 'three';
import { WATER_LOOKS as LOOKS } from '../../../lib/land/flight/planetTables';
import { WAVE_SIZE, waveMap } from './waveMap';
import { liquidSurface } from './liquidSurface';

const SNAP = 1000;
// (a wave tile's metres: the 1 km snap is 25 whole tiles, so the sheet's jump never shows)
export const TILE = 40;
export const FOAM_FROM = 0.5;
export const DRIFT = [0.004, 0.0027]; // tiles a second
export const waveScale = (chop) => 0.08 + 0.9 * chop;
// the whitecaps' second and third readings of the crests, against the tile: each makes the snap's 25
// tiles a whole number of its own (turned by a 3-4-5 rotation), so the sheet's jump never moves them
export const CLUMP = 0.2;
export const TEAR = 4;


// (a touch screen: a tablet, where the waves' cost measured past the 5 % the plan allowed, so they're
// off there; the phone never flies)
export const touchScreen = () =>
  typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0 && typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches;

export function createWater(scene, spec, { tier = 'mid', touch = touchScreen() } = {}) {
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
  const waves = own && typeof w.chop === 'number' && tier !== 'low' && !touch ? waveMap() : null;
  let foam = null;
  if (waves) {
    waves.repeat.set(size / TILE, size / TILE);
    material.normalMap = waves;
    material.normalScale = new THREE.Vector2(waveScale(w.chop), waveScale(w.chop));
    // Wind can carry even a normally calm sea past FOAM_FROM.
    if (w.chop > FOAM_FROM || (rich && spec.astra)) {
      // (whitecaps where the texture's crests rise past what the chop leaves calm; the chop a
      // uniform and the key a constant, so every foaming sea shares one program)
      foam = { uFoamChop: { value: w.chop } };
      material.onBeforeCompile = (sh) => {
        sh.uniforms.uFoamChop = foam.uFoamChop;
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', 'uniform float uFoamChop;\n#include <common>')
          .replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
  // (the crests read twice, the second time larger and turned: where it is high the chop breaks
  // white more readily, where low hardly at all, so whitecaps gather in clumps, never the tile's rows,
  // fewer and larger: the clumps five tiles across and the calm between them wide;
  // and they go with distance, so far out they can't shimmer or show the tile's grid)
  float crest = texture2D( normalMap, vNormalMapUv ).a;
  float clump = smoothstep( 0.2, 0.6, texture2D( normalMap, mat2( 0.8, -0.6, 0.6, 0.8 ) * vNormalMapUv * ${CLUMP.toFixed(2)} + 0.13 ).a );
  float edge = 1.2 - ( uFoamChop - ${FOAM_FROM.toFixed(2)} ) * 0.9 - 0.45 * clump;
  float whitecap = smoothstep( edge, edge + 0.16, crest )
    * smoothstep( ${FOAM_FROM.toFixed(2)}, ${(FOAM_FROM + 0.15).toFixed(2)}, uFoamChop )
    * ( 1.0 - smoothstep( 1500.0, 4000.0, length( vViewPosition ) ) );
  // (and, where one breaks, read a third time, finer and turned the other way, so a whitecap is torn
  // foam, not a flat white shape: seen low over the sea, a solid one reads as paper)
  // (its mip level taken before the branch, and read at it plainly: a tear needs no anisotropy)
  float tlod = log2( max( max( length( dFdx( vNormalMapUv ) ), length( dFdy( vNormalMapUv ) ) ) * ${(WAVE_SIZE * TEAR).toFixed(1)}, 1.0 ) );
  if ( whitecap > 0.0 ) {
    float torn = smoothstep( 0.25, 0.75, textureLod( normalMap, mat2( 0.6, 0.8, -0.8, 0.6 ) * vNormalMapUv * ${TEAR.toFixed(1)} + 0.57, tlod ).a );
    // (torn close by, where it shows; whole further out, where a tear is finer than a pixel and would only fade it)
    float close = 1.0 - smoothstep( 200.0, 700.0, length( vViewPosition ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.9, 0.94, 0.96 ), whitecap * mix( 1.0, mix( 0.15, 1.0, torn ), close ) * 0.85 );
  }`,
          );
      };
      material.customProgramCacheKey = () => 'flight-water-foam';
    }
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size, 1, 1), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.name = 'flight-water';
  // (drawn after the ground, so the shallows show what's under them)
  mesh.renderOrder = 1;
  const enhanced = rich && (spec.round || spec.astra) && (waves || w.kind === 'lava' || (own && spec.astra));
  const liquid = enhanced ? liquidSurface(scene, spec, mesh, size) : null;
  scene.add(mesh);
  return {
    mesh,
    place(ship, at, t = 0, weathering) {
      const x = Math.round(ship.x / SNAP) * SNAP, z = Math.round(ship.z / SNAP) * SNAP;
      mesh.position.set(x - at[0], w.level - at[1], z - at[2]);
      const chop = liquid?.place(ship, x, z, t, spec.astra && weathering);
      if (waves && chop != null) {
        material.normalScale.setScalar(waveScale(chop));
        if (foam) foam.uFoamChop.value = chop;
      }
      // (the swell drifting by the scene's time alone, wrapped so a long flight keeps its fine steps: at
      // 25 tiles, the snap's, so the whitecaps' larger and finer readings never jump at a wrap)
      if (waves) waves.offset.set((t * DRIFT[0]) % 25, (t * DRIFT[1]) % 25);
    },
    // (the wave texture is the page's, shared: a sea's dispose leaves it be)
    dispose() {
      liquid?.dispose();
      scene.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
