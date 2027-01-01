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
//   hullMaterials({ renderer, level, grime }) → Promise<{ [slot]: material }>, the maps loaded; the sets' slots
//       are HullMaterials, weathered by `grime` (GRIME's, by who built it), a clone's set on its own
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
import { atPriority } from '../../assetLoad';
import { loadTexture } from '../textures';

const HULL_MAP_PRIORITY = -2;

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

// A band's cells as panes (RoomMaterial's `cells`: { pane: [w, h], cell: [w, h], lit }, metres): each cell a pane
// in its frame, lit in runs (`lit` of them) or dark glass, a lit one a room seen through it as a pane's, the band
// its mean once a cell is under a few pixels. Built from ROOM_FRAG, which it leaves as it is.
const cellsFrag = ({ pane, cell, lit }) => {
  const f = (v) => v.toFixed(4);
  const [px, py] = [pane[0] / cell[0], pane[1] / cell[1]];
  const mean = lit * px * py * 0.4 * 0.625; // (a lit room's mean, dimmed by its cell's own 0.25 to 1)
  return ROOM_FRAG.replace('float roomLight( vec3 tone ) {', 'float roomPane( vec3 tone, vec2 vRoomUv ) {').replace(
    '  vec3 d = vec3( dot( eye, t ), dot( eye, b ), min( dot( eye, n ), -0.05 ) );',
    `  vec3 d = vec3( dot( eye, t ) * ${f(pane[1] / pane[0])}, dot( eye, b ), min( dot( eye, n ), -0.05 ) );`,
  ) + `
#define ROOM_CELLS
float roomLight( vec3 tone ) {
  vec2 id = floor( vRoomUv );
  vec2 q = ( fract( vRoomUv ) - vec2( ${f((1 - px) / 2)}, ${f((1 - py) / 2)} ) ) / vec2( ${f(px)}, ${f(py)} );
  float far = smoothstep( 0.12, 0.45, max( length( dFdx( vRoomUv ) ), length( dFdy( vRoomUv ) ) ) );
  // (rooms come lit or dark in runs of a few along a row, as rooms do)
  bool on = roomHash( vec2( floor( id.x / 3.0 ), id.y ) + 0.37 ) < ${f(lit)} && roomHash( id + 5.1 ) > 0.12;
  float light = 0.0;
  if ( q.x >= 0.0 && q.x <= 1.0 && q.y >= 0.0 && q.y <= 1.0 ) light = on ? roomPane( tone * ( 0.55 + 0.9 * roomHash( id + 9.7 ) ), vec2( id.x + q.x, q.y ) ) * ( 0.25 + 0.75 * roomHash( id + 2.3 ) ) : 0.02;
  return mix( light, ${f(mean)}, far );
}`;
};

export class RoomMaterial extends THREE.MeshBasicMaterial {
  constructor({ cells = null, ...params } = {}) {
    super({ vertexColors: true, toneMapped: false, name: cells ? 'hull-room-cells' : 'hull-room', ...params });
    this.cells = cells;
  }
  copy(source) {
    super.copy(source);
    this.cells = source.cells ?? null;
    return this;
  }
  onBeforeCompile(shader) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${ROOM_VERT}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vRoomUv = uv;\n  vRoomPos = mvPosition.xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <color_pars_fragment>', `#include <color_pars_fragment>${this.cells ? cellsFrag(this.cells) : ROOM_FRAG}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= roomLight( vColor.rgb );');
  }
  customProgramCacheKey() {
    return this.cells ? 'hull-room-cells' : 'hull-room';
  }
}

// ── Weathering: what space and use leave on a hull ──
//
// Measured against NASA's photographs of the ISS and Mir (docs/superpowers/evidence/space-exteriors/
// 2026-12-15-grime.md): blankets and paint yellowed toward tan in broad patches and chalked pale in
// others, brown stains, runs that stream from vents and seams along the hull, soot held in the seams,
// paint scuffed through to bare metal, fine pitting that dulls the sheen, thin panels that are never
// quite flat. It is laid on every channel the light reads, so the sun and the hull's own shadow show
// it: the colour, the roughness (dirt matt, bare metal bright), the metalness (dirt none, bare metal
// all) and the normal (pits, and a panel's slow buckle, which breaks the sun's sheen up). Laid in the
// part's own space (its plan's frame, a station a unit across), so it sits at the structure's own
// scale whatever the plating's tile, and the same on every level. `grime` 0 … 1: how much of it.
export const GRIME = Object.freeze({ own: 0.7, rm: 0.45, sw: 1.4, wreck: 1.4, thing: 0.8 });
const GRIME_VERT = `
varying vec3 vHullAt;`;
export const GRIME_FRAG = `
varying vec3 vHullAt;
uniform float uGrime;
float hullDirt = 0.0; // (how much of this point is stain, run or soot: matt, and no metal)
float hullBare = 0.0; // (how much is paint scuffed through to the metal: bright, and all metal)
float grimeHash( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float grimeNoise( vec3 x ) {
  vec3 i = floor( x ), f = fract( x );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( grimeHash( i ), grimeHash( i + vec3( 1, 0, 0 ) ), f.x ), mix( grimeHash( i + vec3( 0, 1, 0 ) ), grimeHash( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
              mix( mix( grimeHash( i + vec3( 0, 0, 1 ) ), grimeHash( i + vec3( 1, 0, 1 ) ), f.x ), mix( grimeHash( i + vec3( 0, 1, 1 ) ), grimeHash( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z );
}
float grimeFbm( vec3 p ) { return 0.55 * grimeNoise( p ) + 0.3 * grimeNoise( p * 2.1 + 3.7 ) + 0.15 * grimeNoise( p * 4.3 + 9.1 ); }
// (a height's slope laid on the view's normal: three's bump, by the surface's own size on screen; h in the
// part's own units, scale the view's units to one of them)
vec3 hullBump( vec3 at, vec3 n, float h, float scale, float face ) {
  vec3 sx = dFdx( at ), sy = dFdy( at );
  vec3 r1 = cross( sy, n ), r2 = cross( n, sx );
  float det = dot( sx, r1 ) * face;
  vec3 grad = sign( det ) * scale * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
  return normalize( abs( det ) * n - grad );
}`;
// (after the map and the vertex colour: the albedo weathered; after the roughness and the metalness maps: the
// dirt matt and no metal, the bare metal bright and all metal; after the normal map: pitted and buckled)
const GRIME_ALBEDO = `
  {
    vec3 gp = vHullAt;
    float g1 = min( uGrime, 1.0 );
    vec3 aged = diffuseColor.rgb * vec3( 0.86, 0.72, 0.5 ); // (old blanket and paint: yellowed toward tan)
    vec3 brown = diffuseColor.rgb * vec3( 0.48, 0.36, 0.24 ); // (a stain, a run: brown, never black)
    // the whole of it a little aged, and broad patches more so, soft-edged; the patches between chalked pale by the sun
    float broad = grimeFbm( gp * 2.6 );
    float fade = smoothstep( 0.3, 0.9, broad );
    float chalk = ( 1.0 - smoothstep( 0.2, 0.5, broad ) ) * smoothstep( 0.35, 0.7, grimeNoise( gp * 11.0 + 2.2 ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, aged, clamp( uGrime * ( 0.35 + 0.75 * fade ), 0.0, 1.0 ) );
    float paint = 1.0 - metalness; // (paint and blanket chalk and scuff; a set that is metal already, a solar wing's, does neither)
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( dot( diffuseColor.rgb, vec3( 0.3333 ) ) ) * 1.18 + 0.02, g1 * 0.3 * chalk * paint );
    // runs: long along the plan's up, thin across it, fading out as they go
    float run = smoothstep( 0.42, 0.8, grimeFbm( vec3( gp.x * 30.0, gp.y * 2.4, gp.z * 30.0 ) ) ) * ( 0.6 + 0.4 * grimeNoise( gp * 7.0 ) );
    // stains: soft brown blots where a vent or a plume has been
    float stain = smoothstep( 0.5, 0.85, grimeFbm( gp * 9.0 + 5.3 ) );
    // soot: what the seams and the recesses hold, and a little round them (the set's own occlusion, read soft)
    float soot = 0.0;
    #ifdef USE_AOMAP
      soot = smoothstep( 0.04, 0.4, 1.0 - texture2D( aoMap, vAoMapUv, 1.5 ).r ) * ( 0.45 + 0.55 * fade );
    #endif
    hullDirt = clamp( uGrime * ( 0.9 * run + 0.85 * stain + 0.8 * soot ), 0.0, 0.9 );
    diffuseColor.rgb = mix( diffuseColor.rgb, brown, hullDirt );
    // scuffs: paint worn through to the metal in fine scratches and flecks, gathered where things have rubbed
    float rubbed = smoothstep( 0.45, 0.75, grimeNoise( gp * 5.0 + 7.7 ) );
    float scratch = smoothstep( 0.7, 0.8, grimeFbm( vec3( gp.x * 90.0, gp.y * 700.0, gp.z * 700.0 ) + 1.9 ) ) + smoothstep( 0.72, 0.8, grimeFbm( gp * 420.0 + 6.1 ) );
    hullBare = g1 * paint * min( scratch, 1.0 ) * rubbed * ( 1.0 - hullDirt ) * ( 1.0 - smoothstep( 0.0008, 0.0025, length( fwidth( gp ) ) ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.56, 0.57, 0.6 ), hullBare );
  }`;
const GRIME_ROUGH = `
  roughnessFactor = clamp( roughnessFactor + uGrime * ( 0.3 * ( grimeFbm( vHullAt * 5.0 + 4.1 ) - 0.45 ) + 0.1 * ( grimeNoise( vHullAt * 260.0 ) - 0.5 ) ), 0.04, 1.0 );
  roughnessFactor = mix( mix( roughnessFactor, 0.94, hullDirt * 0.85 ), 0.3, hullBare );`;
const GRIME_METAL = `
  metalnessFactor = mix( metalnessFactor * ( 1.0 - 0.85 * hullDirt ), 1.0, hullBare );`;
// (a panel's slow buckle, a few hundredths of a radian, and pits a pixel cannot hold faded out before they glitter)
const GRIME_NORMAL = `
  if ( uGrime > 0.0 ) {
    float px = length( fwidth( vHullAt ) );
    float fine = 1.0 - smoothstep( 0.0006, 0.002, px );
    float h = min( uGrime, 1.0 ) * ( 0.0007 * grimeNoise( vHullAt * 70.0 + 3.3 ) + fine * 0.00016 * grimeNoise( vHullAt * 900.0 ) );
    normal = hullBump( - vViewPosition, normal, h, length( fwidth( vViewPosition ) ) / max( px, 1e-9 ), faceDirection );
  }`;

// its normal map read again `k` times finer over its own repeat, faded where a repeat of it is under a few dozen
// pixels, so it never glitters: the panels a hull's size from far, their rivets and fine seams close (a gate's ring)
export const fineNormal = (k) => `
  {
    vec2 fineUv = vNormalMapUv * ${k.toFixed(1)};
    vec3 fineN = texture2D( normalMap, fineUv ).xyz * 2.0 - 1.0;
    #if defined( USE_PACKED_NORMALMAP )
      fineN = vec3( fineN.xy, sqrt( saturate( 1.0 - dot( fineN.xy, fineN.xy ) ) ) );
    #endif
    float fine = 1.0 - smoothstep( 0.04, 0.15, max( length( dFdx( fineUv ) ), length( dFdy( fineUv ) ) ) );
    mapN.xy += fineN.xy * normalScale * 0.7 * fine;
  }`;

// the colour and the roughness read again the same way: each finer read over the set's own, as a ratio to its
// own blurred self (a far mip), so the plate keeps its tone and gains what a close eye wants of it; faded as
// the normal's is. A 4,096 tile covers many metres of a station: close to, this is what keeps a rivet a rivet.
export const fineColour = (k) => `
  #ifdef USE_MAP
  {
    vec2 fineUv = vMapUv * ${k.toFixed(1)};
    float fine = 1.0 - smoothstep( 0.04, 0.15, max( length( dFdx( fineUv ) ), length( dFdy( fineUv ) ) ) );
    vec3 ratio = texture2D( map, fineUv ).rgb / max( texture2D( map, fineUv, 6.0 ).rgb, vec3( 0.02 ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), clamp( ratio, 0.5, 1.6 ), 0.8 * fine );
  }
  #endif`;
export const fineRough = (k) => `
  #ifdef USE_ROUGHNESSMAP
  {
    vec2 fineUv = vRoughnessMapUv * ${k.toFixed(1)};
    float fine = 1.0 - smoothstep( 0.04, 0.15, max( length( dFdx( fineUv ) ), length( dFdy( fineUv ) ) ) );
    float ratio = texture2D( roughnessMap, fineUv ).g / max( texture2D( roughnessMap, fineUv, 6.0 ).g, 0.05 );
    roughnessFactor = clamp( roughnessFactor * mix( 1.0, clamp( ratio, 0.6, 1.5 ), 0.8 * fine ), 0.04, 1.0 );
  }
  #endif`;

// Its maps read again `k` times coarser, turned, as a ratio to their own mean, where a repeat of them falls under
// a few dozen pixels (the macro read): a plating tiled every few metres takes tone steps tens of times as wide far
// off, so its repeat never reads as a tile from a kilometre; and its roughness widened as its detail averages out
// under a pixel, so a far hull neither glitters nor goes flat.
export const macroRead = (k) => `
  #ifdef USE_MAP
  {
    vec2 macroUv = mat2( 0.8, -0.6, 0.6, 0.8 ) * vMapUv / ${k.toFixed(1)} + vec2( 0.37, 0.71 );
    float far = smoothstep( 0.01, 0.08, max( length( dFdx( vMapUv ) ), length( dFdy( vMapUv ) ) ) );
    vec3 ratio = texture2D( map, macroUv ).rgb / max( texture2D( map, macroUv, 9.0 ).rgb, vec3( 0.02 ) );
    diffuseColor.rgb *= mix( vec3( 1.0 ), clamp( ratio, 0.65, 1.4 ), 0.75 * far );
  }
  #endif`;
export const macroRough = () => `
  #ifdef USE_ROUGHNESSMAP
  roughnessFactor = clamp( roughnessFactor + 0.18 * smoothstep( 0.002, 0.05, max( length( dFdx( vRoughnessMapUv ) ), length( dFdy( vRoughnessMapUv ) ) ) ), 0.04, 1.0 );
  #endif`;

// A hull's lit material, weathered (its `grime` a uniform of its own, a clone's its own copy); `fine`: its
// maps read again that many times finer (fineNormal, fineColour, fineRough), or 0; `macro`: read again that many
// times coarser far off (macroRead, macroRough), or 0; `place`: what its weathering's place is its position
// times, or 1 (a hull built in metres takes one over its length, as its weathering was laid for a hull a unit
// long). With neither, its shader is as it was.
export class HullMaterial extends THREE.MeshStandardMaterial {
  constructor(params = {}) {
    const { grime = GRIME.own, fine = 0, macro = 0, place = 1, ...rest } = params;
    super(rest);
    this.grime = { value: grime };
    this.fine = fine;
    this.macro = macro;
    this.place = place;
  }
  copy(source) {
    super.copy(source);
    this.grime = { value: source.grime?.value ?? GRIME.own };
    this.fine = source.fine ?? 0;
    this.macro = source.macro ?? 0;
    this.place = source.place ?? 1;
    return this;
  }
  onBeforeCompile(shader) {
    shader.uniforms.uGrime = this.grime;
    const at = this.place === 1 ? 'position' : `position * ${this.place.toExponential(6)}`;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>${GRIME_VERT}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n  vHullAt = ${at};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${GRIME_FRAG}`)
      .replace('#include <color_fragment>', `#include <color_fragment>${GRIME_ALBEDO}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${GRIME_ROUGH}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${GRIME_METAL}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${GRIME_NORMAL}`);
    // (the finer reads go under the weathering: dirt lies on the plate's detail, not the other way)
    if (this.fine)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `mapN.xy *= normalScale;${fineNormal(this.fine)}`))
        .replace('#include <color_fragment>', `${fineColour(this.fine)}\n#include <color_fragment>`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${fineRough(this.fine)}`);
    if (this.macro)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <color_fragment>', `${macroRead(this.macro)}\n#include <color_fragment>`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${macroRough()}`);
  }
  customProgramCacheKey() {
    const more = `${this.macro ? `-macro-${this.macro}` : ''}${this.place === 1 ? '' : `-at-${this.place.toExponential(6)}`}`;
    return (this.fine ? `hull-grime-fine-${this.fine}` : 'hull-grime') + more;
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

export async function hullMaterials({ renderer = null, level = 'high', load = loadTexture, grime = GRIME.own } = {}) {
  const maps = new Map();
  const mapOf = (set, role) => {
    const url = hullMapUrl(set, role, level);
    if (!maps.has(url)) maps.set(url, atPriority(HULL_MAP_PRIORITY, () => load(url, { renderer, color: role === 'color', wrap: true })));
    return maps.get(url);
  };
  const out = {};
  await Promise.all(
    Object.entries(SETS).map(async ([slot, s]) => {
      const [map, normalMap, arm] = await Promise.all([mapOf(s.set, 'color'), mapOf(s.set, 'normal'), s.plain ? null : mapOf(s.set, 'arm')]);
      // (stone: its scan's roughness reads wet under a low star, so it is matt throughout and no metal)
      const m = s.plain
        ? new THREE.MeshStandardMaterial({ map, normalMap, metalness: 0, roughness: 0.94 })
        : new HullMaterial({ map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm, metalness: s.metalness, roughness: s.roughness, vertexColors: true, grime });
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
// (a clone) has them too; one made before they came is told through `whenMaps`. `defer(start)` lets a caller
// hold the texture fetches behind a world's foreground boot (returning an optional cancel).
export function hullMaterialsNow({ renderer = null, level = 'high', load = loadTexture, live = false, grime = GRIME.own, defer = null } = {}) {
  const out = {};
  const waits = [];
  const jobs = [];
  let cancelled = false;
  for (const [slot, s] of Object.entries(SETS)) {
    const m = s.plain ? new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.94 }) : new HullMaterial({ metalness: s.metalness, roughness: 0.6, vertexColors: true, grime });
    m.normalScale.setScalar(s.plain && level === 'low' ? s.normal * 0.6 : s.normal);
    if (slot === 'bay') {
      m.lightMap = whiteTexel();
      m.lightMapIntensity = BAY_LIGHT;
    }
    m.name = `hull-${slot}`;
    out[slot] = m;
    const roles = rolesOf(s);
    waits.push(
      new Promise((resolve) => {
        jobs.push(() => {
          if (cancelled) return resolve(null);
          Promise.all(roles.map((role) => load(hullMapUrl(s.set, role, level), { renderer, color: role === 'color', wrap: true })))
            .then(([map, normalMap, arm]) => (cancelled ? null : { slot, maps: arm ? { map, normalMap, aoMap: arm, roughnessMap: arm, metalnessMap: arm, roughness: s.roughness } : { map, normalMap } }))
            .catch(() => null)
            .then(resolve);
        });
      }),
    );
  }
  const start = () => {
    for (const job of jobs) job();
  };
  const stop = typeof defer === 'function' ? defer(start) : (start(), null);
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
            if (r && !cancelled) lay(r.slot, r.maps);
          }),
        ),
      ),
  });
  Object.defineProperty(out, 'cancel', {
    enumerable: false,
    value: () => {
      cancelled = true;
      stop?.();
    },
  });
  // (live: the maps are laid on these very materials, for a maker that keeps them as they are)
  if (live)
    out.whenMaps((slot, maps) => {
      Object.assign(out[slot], maps);
      out[slot].needsUpdate = true;
    });
  return out;
}
