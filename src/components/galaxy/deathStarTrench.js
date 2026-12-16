// The first Death Star's equatorial trench, his own model's (deathStarLook.js's
// DS_TRENCH), cut on every level to the trench the ship flies down: the hull
// mesh models a trench 0.43 units wide and 0.25 deep on the galaxy's station,
// where the ship's solid (universe/deep.js's trenchBand) lets it down a band
// 1.08 wide to 2.02 under the hull, and the trench run's model laid round
// the station (universe/trench.js) is 1.68 wide and 2.47 deep. His rims, walls
// and floor are moved out and down to the trench run's channel and a little
// past it (trenchShape, SLACK), so the hull is closed round the trench run's
// model where it is drawn (within 110 units of the camera, 75 on a small
// screen), his own trench is the same trench where it is not, and the ship
// never passes through what is drawn. His walls, two flat bands in his colour
// map, get plating cut into panels and rows of lit windows, each lit where his
// emissive map lights his; the floor keeps his map and his windows.
//
// dressDeathStar(root, segments) → the number of meshes dressed: his hull
//   (material `Death_Star`, with his emissive map), on every level (the cuts
//   are one mesh, their maps 4,096 to 1,024). galaxy/models.js's finishShip
//   calls it for the `deathstar` kind.
//   The cost: no triangle, texture or draw more; the hull's positions as
//   floats (9,420 vertices, 113 KB) in place of their packed integers; on a
//   wall's fragments a dozen ALU and one texture read more.
// WALL_GLSL: the fragment's part, for a test to read.

import * as THREE from 'three';
import { DS_SEGMENTS, DS_TRENCH, reshapeTrench, trenchShape } from './deathStarLook';

const f = (x) => x.toFixed(6);
const [S0, S1] = DS_TRENCH.south;
const [N0, N1] = DS_TRENCH.north;

export const WALL_GLSL = `
float dsWall = 0.0;
vec3 dsGlow = vec3( 0.0 );
float dsHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
// a wall's colour at row v of his map: its plating in panels, the seams dark, deeper darker; its windows, lit
// as his emissive map lights them, into dsGlow. px: how many windows a pixel spans (none under a couple)
vec3 dsWallAt( vec2 uv, vec3 base, float px ) {
  float k = -1.0;
  if ( uv.y >= ${f(S0)} && uv.y <= ${f(S1)} ) k = ( uv.y - ${f(S0)} ) / ${f(S1 - S0)};
  else if ( uv.y <= ${f(N0)} && uv.y >= ${f(N1)} ) k = ( ${f(N0)} - uv.y ) / ${f(N0 - N1)};
  if ( k < 0.0 ) return base;
  dsWall = 1.0;
  vec2 c = vec2( uv.x * ${f(DS_TRENCH.around)}, k * 7.0 );
  vec2 g = abs( fract( c ) - 0.5 );
  vec2 p = vec2( uv.x * ${f(DS_TRENCH.around / 4)}, k * 3.0 );
  vec2 gp = abs( fract( p ) - 0.5 );
  float seam = smoothstep( 0.46, 0.5, max( gp.x, gp.y ) ) * ( 1.0 - smoothstep( 0.3, 1.0, px ) );
  vec3 wall = base * ( 0.86 + 0.28 * dsHash( floor( p ) ) ) * ( 1.0 - 0.5 * seam ) * mix( 1.0, 0.65, k );
  // the windows: rows 1 to 5 of 7, each its own pane, lit where his are
  float row = step( 1.0, c.y ) * step( c.y, 6.0 );
  float pane = ( 1.0 - smoothstep( 0.26, 0.34, g.x ) ) * ( 1.0 - smoothstep( 0.16, 0.24, g.y ) ) * row;
  float uc = ( floor( c.x ) + 0.5 ) / ${f(DS_TRENCH.around)};
  float vr = mix( ${f(DS_TRENCH.windows[0])}, ${f(DS_TRENCH.windows[1])}, clamp( ( c.y - 1.0 ) / 5.0, 0.0, 1.0 ) );
  vec3 his = textureLod( emissiveMap, vec2( uc, vr ), 0.0 ).rgb;
  float lit = smoothstep( 0.12, 0.3, dot( his, vec3( 0.3333 ) ) );
  float small = smoothstep( 0.5, 2.0, px );
  float glow = mix( pane * lit, 0.43 * 0.24 * 5.0 / 7.0, small );
  vec3 warm = mix( vec3( 1.0, 0.86, 0.66 ), vec3( 0.84, 0.9, 1.0 ), dsHash( floor( c ) + 7.0 ) );
  dsGlow = warm * glow;
  return wall * ( 1.0 - 0.8 * mix( pane, 0.17 * 5.0 / 7.0, small ) );
}`;

function patch(shader) {
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>${WALL_GLSL}`)
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>\n  diffuseColor.rgb = dsWallAt( vMapUv, diffuseColor.rgb, max( abs( dFdx( vMapUv.x ) ), abs( dFdy( vMapUv.x ) ) ) * ${f(DS_TRENCH.around)} );`,
    )
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  if ( dsWall > 0.5 ) totalEmissiveRadiance = emissive * dsGlow;');
}

const HULL = /^Death_Star$/;

// the hull's positions as floats of its own (the file packs them in integers, which can't be moved, and the
// parse is shared): its trench cut to the shape, its bounds again
function reshaped(geometry, shape) {
  const g = geometry.clone();
  const a = g.attributes.position;
  const p = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) p.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
  reshapeTrench(p, shape);
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export function dressDeathStar(root, segments = DS_SEGMENTS) {
  const shape = trenchShape(segments);
  let dressed = 0;
  root.traverse((o) => {
    const m = o.isMesh && !Array.isArray(o.material) ? o.material : null;
    if (!m || !HULL.test(m.name ?? '') || !m.map || !m.emissiveMap || o.userData.dsTrench) return;
    o.userData.dsTrench = true;
    o.geometry = reshaped(o.geometry, shape);
    if (!m.userData.dsTrench) {
      m.userData.dsTrench = true;
      m.onBeforeCompile = patch;
      m.customProgramCacheKey = () => 'ds-trench';
      m.needsUpdate = true;
    }
    dressed++;
  });
  return dressed;
}
