// The materials a built hull wears, one a slot of lib/three/hull/build.js's,
// and its geometry from the builder's numbers. The plating, the worn plate
// and the dark steel are tiled PBR sets (scripts/space-hull-textures.mjs:
// colour, normal, and occlusion, roughness and metalness packed), at 4,096 on
// High and Ultra, 2,048 on Mid and 1,024 on Low: the same material on every
// level, its maps the level's. A part's own paint is its vertex colour over
// the set's colour, which is near white.
//
//   HULL_SIZE: { [level]: '4k' | '2k' | '1k' }; hullMapUrl(set, role, level)
//   hullMapUrls(level) → Set of URLs, one a file across all the slots
//   hullMaterials({ renderer, level }) → Promise<{ [slot]: material }>, the maps loaded
//       (lib/three/textures' loadTexture: one download and one texture a file, whoever asks)
//   hullMaterialsNow({ renderer, level, live }) → { [slot]: material } at once (a thing far off when it is
//       first drawn, whose maker cannot wait): `live` lays each set's maps on them as they come in;
//       without it the maker lays them on its own copies (`whenMaps(lay)`)
//   hullGeometry({ position, normal, uv, color }) → BufferGeometry
//   BAY_LIGHT: what a bay's baked light of 1 is worth to the room (its lightMap's strength)
//
// The slots: plating, worn, dark, rust (the sets; rust the weathered stations' plates run with rust); rock (a craggy stone, its colour the
// material's own); bay (the worn plate, its vertex
// colour the light its strips throw there, baked by the plan, laid on as a
// light map of one texel: lit by its fixtures on every level, with no light
// added to the scene); pane (dark glass); room (a lit window: a room seen
// through it, RoomMaterial); glow and blink (what gives light: their vertex
// colours over 1, drawn as they are for the bloom to find).
//
//   RoomMaterial: a lit window's glass with a room behind it, drawn by interior mapping: each
//       pane's UV (hull.pane's: a unit its height) opens on a room ROOM_DEPTH deep, a lamp on its
//       ceiling and its floor, walls and back wall lit by it, so a window has depth that moves as the
//       ship does; its vertex colour is the room's light. A room under a few pixels is its mean.

import * as THREE from 'three';
import { loadTexture } from '../textures';

export const HULL_SIZE = Object.freeze({ low: '1k', mid: '2k', high: '4k', ultra: '4k' });
export const hullMapUrl = (set, role, level = 'high') => `/textures/space/hull/${set}-${role}-${HULL_SIZE[level] ?? '2k'}.ktx2`;
export const BAY_LIGHT = 2.6;

const SETS = Object.freeze({
  plating: { set: 'plating', metalness: 0.12, roughness: 1, normal: 1.4 },
  worn: { set: 'worn', metalness: 0.3, roughness: 1, normal: 1.2 },
  dark: { set: 'dark', metalness: 0.85, roughness: 1, normal: 1 },
  rust: { set: 'rust', metalness: 0.4, roughness: 1, normal: 1.1 },
  bay: { set: 'worn', metalness: 0.3, roughness: 1, normal: 1.2 },
  rock: { set: 'rock', normal: 1.6, plain: true },
});

const rolesOf = (s) => s.plain ? ['color', 'normal'] : ['color', 'normal', 'arm'];
export const hullMapUrls = (level) => new Set(Object.values(SETS).flatMap((s) => rolesOf(s).map((role) => hullMapUrl(s.set, role, level))));

export function hullGeometry({ position, normal, uv, color }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.computeBoundingSphere();
  return g;
}

// ── A lit window's room ──

export const ROOM_DEPTH = 0.9; // (a room's depth behind its window, in the window's heights)
const ROOM_VERT = `
varying vec2 vRoomUv;
varying vec3 vRoomPos;`;
// (the room's surfaces, lit by its lamp: what the ray through the glass meets first)
export const ROOM_FRAG = `
varying vec2 vRoomUv;
varying vec3 vRoomPos;
float roomHash( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float roomLight( vec3 tone ) {
  // the pane's own frame from the screen: its normal toward the eye, its u and v along the glass
  vec3 dpx = dFdx( vRoomPos ), dpy = dFdy( vRoomPos );
  vec2 dux = dFdx( vRoomUv ), duy = dFdy( vRoomUv );
  vec3 n = normalize( cross( dpx, dpy ) );
  if ( dot( n, vRoomPos ) > 0.0 ) n = -n;
  vec3 px = cross( dpy, n ), py = cross( n, dpx );
  vec3 t = px * dux.x + py * duy.x;
  vec3 b = px * dux.y + py * duy.y;
  float s = inversesqrt( max( max( dot( t, t ), dot( b, b ) ), 1e-20 ) );
  t *= s;
  b *= s;
  vec3 eye = normalize( vRoomPos );
  vec3 d = vec3( dot( eye, t ), dot( eye, b ), min( dot( eye, n ), -0.05 ) );
  // the room this fragment's window opens on: a pane-height wide, ROOM_DEPTH deep
  float cell = floor( vRoomUv.x );
  vec3 p = vec3( fract( vRoomUv.x ), clamp( vRoomUv.y, 0.0, 1.0 ), 0.0 );
  float tx = d.x > 0.0 ? ( 1.0 - p.x ) / d.x : ( d.x < 0.0 ? -p.x / d.x : 1e9 );
  float ty = d.y > 0.0 ? ( 1.0 - p.y ) / d.y : ( d.y < 0.0 ? -p.y / d.y : 1e9 );
  float tz = -${ROOM_DEPTH.toFixed(2)} / d.z;
  float hitT = min( tx, min( ty, tz ) );
  vec3 h = p + d * hitT;
  float deep = clamp( -h.z / ${ROOM_DEPTH.toFixed(2)}, 0.0, 1.0 ); // (0 at the glass, 1 at the back)
  float r = roomHash( vec2( cell, floor( vRoomUv.y ) ) + tone.rg * 17.0 );
  // the lamp: a bar across the ceiling, somewhere in the front half of the room; its pool on the floor
  float lampAt = 0.25 + 0.3 * r;
  float light;
  if ( hitT == tz ) {
    // the back wall: lit from above, a dark run of furniture along its foot, a doorway in one room of three
    light = 0.28 + 0.32 * h.y;
    if ( h.y < 0.32 && fract( h.x * 2.0 + r ) < 0.7 ) light *= 0.35;
    if ( r > 0.66 && abs( h.x - 0.3 - r * 0.4 ) < 0.1 && h.y < 0.75 ) light *= 0.15;
  } else if ( hitT == ty && d.y > 0.0 ) {
    // the ceiling, dim but for the lamp
    float bar = smoothstep( 0.09, 0.03, abs( deep - lampAt ) ) * smoothstep( 0.48, 0.4, abs( h.x - 0.5 ) );
    light = 0.1 + 3.2 * bar;
  } else if ( hitT == ty ) {
    // the floor, its pool of light under the lamp
    float f = deep - lampAt;
    light = 0.1 + 0.55 * exp( -8.0 * ( f * f + 0.3 * ( h.x - 0.5 ) * ( h.x - 0.5 ) ) );
  } else {
    // a side wall: lit more toward the ceiling and the lamp
    float f = deep - lampAt;
    light = 0.18 + 0.25 * h.y + 0.35 * exp( -10.0 * f * f );
  }
  // (deep corners darker; the glass's own sheen at a glancing look)
  light *= 1.0 - 0.35 * deep * deep;
  light += 0.08 * pow( 1.0 - abs( d.z ), 4.0 );
  // a room under a few pixels is its mean: no glitter from far off
  float far = smoothstep( 0.12, 0.45, max( length( dux ), length( duy ) ) );
  return mix( light, 0.4, far );
}`;

export class RoomMaterial extends THREE.MeshBasicMaterial {
  constructor(params = {}) {
    super({ vertexColors: true, toneMapped: false, name: 'hull-room', ...params });
  }
  onBeforeCompile(shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${ROOM_VERT}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vRoomUv = uv;\n  vRoomPos = mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_pars_fragment>', `#include <color_pars_fragment>${ROOM_FRAG}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= roomLight( vColor.rgb );');
  }
  customProgramCacheKey() {
    return 'hull-room';
  }
}

let white = null;
const whiteTexel = () => {
  if (!white) {
    white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
    white.channel = 0; // (the hull has one set of UVs)
    white.needsUpdate = true;
  }
  return white;
};

export async function hullMaterials({ renderer = null, level = 'high', load = loadTexture } = {}) {
  const maps = new Map();
  const mapOf = (set, role) => {
    const url = hullMapUrl(set, role, level);
    if (!maps.has(url)) maps.set(url, load(url, { renderer, color: role === 'color', wrap: true }));
    return maps.get(url);
  };
  const out = {};
  await Promise.all(
    Object.entries(SETS).map(async ([slot, s]) => {
      const [map, normalMap, arm] = await Promise.all([mapOf(s.set, 'color'), mapOf(s.set, 'normal'), s.plain ? null : mapOf(s.set, 'arm')]);
      // (stone: its scan's roughness reads wet under a low star, so it is matt throughout and no metal)
      const m = s.plain
        ? new THREE.MeshStandardMaterial({ map, normalMap, metalness: 0, roughness: 0.94 })
        : new THREE.MeshStandardMaterial({ map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm, metalness: s.metalness, roughness: s.roughness, vertexColors: true });
      // (stone's relief is eased at 1,024, where its fine normals glitter under a low star)
      m.normalScale.setScalar(s.plain && level === 'low' ? s.normal * 0.6 : s.normal);
      if (slot === 'bay') {
        m.lightMap = whiteTexel();
        m.lightMapIntensity = BAY_LIGHT;
      }
      m.name = `hull-${slot}`;
      out[slot] = m;
    }),
  );
  out.pane = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0.9, vertexColors: true, name: 'hull-pane' });
  out.room = new RoomMaterial();
  out.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, name: 'hull-glow' });
  out.blink = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, name: 'hull-blink' });
  return out;
}

// The same materials at once, their maps laid on as they come: for a maker that cannot wait (a gate's ring, a
// relay's mast), whose thing is far off when it is first drawn. A material made of one that has its maps
// (a clone) has them too; one made before they came is told through `whenMaps`.
export function hullMaterialsNow({ renderer = null, level = 'high', load = loadTexture, live = false } = {}) {
  const out = {};
  const waits = [];
  for (const [slot, s] of Object.entries(SETS)) {
    const m = s.plain ? new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.94 }) : new THREE.MeshStandardMaterial({ metalness: s.metalness, roughness: 0.6, vertexColors: true });
    m.normalScale.setScalar(s.plain && level === 'low' ? s.normal * 0.6 : s.normal);
    if (slot === 'bay') {
      m.lightMap = whiteTexel();
      m.lightMapIntensity = BAY_LIGHT;
    }
    m.name = `hull-${slot}`;
    out[slot] = m;
    const roles = rolesOf(s);
    waits.push(
      Promise.all(roles.map((role) => load(hullMapUrl(s.set, role, level), { renderer, color: role === 'color', wrap: true })))
        .then(([map, normalMap, arm]) => ({ slot, maps: arm ? { map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: s.roughness } : { map, normalMap } }))
        .catch(() => null),
    );
  }
  out.pane = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.08, metalness: 0.9, vertexColors: true, name: 'hull-pane' });
  out.room = new RoomMaterial();
  out.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, name: 'hull-glow' });
  out.blink = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, name: 'hull-blink' });
  // whenMaps(lay): `lay(slot, maps)` for each set as it comes in (the caller lays them on its own materials)
  Object.defineProperty(out, 'whenMaps', {
    enumerable: false,
    value: (lay) =>
      Promise.all(
        waits.map((w) =>
          w.then((r) => {
            if (r) lay(r.slot, r.maps);
          }),
        ),
      ),
  });
  // (live: the maps are laid on these very materials, for a maker that keeps them as they are)
  if (live)
    out.whenMaps((slot, maps) => {
      Object.assign(out[slot], maps);
      out[slot].needsUpdate = true;
    });
  return out;
}
