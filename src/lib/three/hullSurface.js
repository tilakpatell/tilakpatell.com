// The Imperial II's paint, read at the size of the ship. The file's paint
// map is one sheet of plates laid about thirteen times across a 1,600 m hull
// and it holds no colour: past a close pass it averages to one grey, and
// nothing but the vertex colours breaks the hull up. This is a layer of our
// own over the owner's maps, in the hull's own metres, changing none of
// them: fields of plates a little lighter and darker and a little warmer and
// cooler than their neighbours, grime drawn aft along the hull, each field
// with its own roughness so the sun's glint moves from plate to plate as the
// ship turns, and the marks a hit leaves. The paint's level is set here too.
//
//   SURFACE                the numbers: the paint's gain and its ceiling, the fields' sizes and depths
//   paintLevel(albedo)     the file's albedo → the paint's (the gain, eased under the ceiling)
//   fieldTone(h)           a field's tone from its hash, 0 … 1 → a multiplier round 1
//   surfaceShader({ vertexShader, fragmentShader }) → { vertexShader, fragmentShader, swapped }   pure strings
//   plateHull(root)        teaches the layer to the hull's painted materials, once each → how many
//   scar(root, { kind: 'scorch' | 'hole' | 'fire', at: [x, y, z], size }) → whether it took
//       a mark on the paint, `at` in the hull's metres and `size` its radius in metres; the newest SCARS are kept
//   turretAt(root, id)     a mount to aim and recoil: null, the file has no turret of its own (its guns are part of the hull's one mesh)
//
// Classic renderer only (GLSL through onBeforeCompile, after whatever the
// material was taught before and under whatever is taught after: the house
// look, the picture, the space light's finish). A node material ignores it.
//
// The level. The file's albedo is its paint map (0.50 linear) by its factor
// (0.89, 0.90, 0.95) by its vertex colours (mean 0.58): 0.26, a mid-dark grey.
// It was made for the viewer's studio key of 5.15; under the map's 2.35 the
// plate square to the star gives 0.19 and nothing reaches the display's upper
// half. A pale grey paint is 0.35 to 0.45. The gain takes the mean to 0.40
// and eases what it lifts under `ceiling`, so no texel is brighter than paint
// can be.
import * as THREE from 'three';

export const SCARS = 16;
export const SURFACE = Object.freeze({
  gain: 1.54, // 0.26 → 0.40
  knee: 0.6, // linear below it
  ceiling: 0.82, // white paint; nothing over it
  field: [96, 64], // a field of plates, metres along the hull and across it
  plate: [24, 16], // a plate in it
  fieldDepth: 0.2, // ±10 % field to field
  plateDepth: 0.1, // ±5 % plate to plate
  hue: 0.03, // a field's warm or cool lean
  grime: 0.16, // the most the grime takes
  rough: [0.14, 0.06], // a field's and a plate's own roughness, about the map's
  names: /^(Painted alloy|Drive casings)$/,
});

export function paintLevel(albedo, s = SURFACE) {
  const a = Math.max(0, albedo) * s.gain;
  const room = s.ceiling - s.knee;
  return a <= s.knee ? a : s.knee + room * (1 - Math.exp(-(a - s.knee) / room));
}
export const fieldTone = (h, depth = SURFACE.fieldDepth) => 1 + depth * (h - 0.5);

const f = (n) => (Number.isInteger(n) ? `${n}.0` : `${n}`);
const VS_PARS = `
uniform mat4 uHsFrame;
varying vec3 vHsPos;
varying vec3 vHsNrm;`;
const VS_MAIN = `
vHsPos = ( uHsFrame * vec4( position, 1.0 ) ).xyz;
vHsNrm = normalize( mat3( uHsFrame ) * normal );`;
const FS_PARS = `
varying vec3 vHsPos;
varying vec3 vHsNrm;
uniform float uHsOn;
uniform vec4 uHsScars[ ${SCARS} ];
uniform int uHsScarCount;
float hsHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.y ); }
float hsNoise( vec2 p ) {
  vec2 i = floor( p ), u = fract( p ); u = u * u * ( 3.0 - 2.0 * u );
  return mix( mix( hsHash( i ), hsHash( i + vec2( 1.0, 0.0 ) ), u.x ), mix( hsHash( i + vec2( 0.0, 1.0 ) ), hsHash( i + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
// a face's own plane: the deck and the belly by the hull's length and beam, a wall by its length and height
vec2 hsPlane() { return abs( vHsNrm.y ) > 0.5 ? vHsPos.zx : vec2( vHsPos.z, vHsPos.y * 2.0 + vHsPos.x * 0.37 ); }
// a cell of a course of plates, each row set off from the last; .xy the cell, .z how far the eye is from seeing it
vec3 hsCell( vec2 q, vec2 size ) {
  vec2 c = q / size;
  c.x += 0.5 * mod( floor( c.y ), 2.0 );
  vec2 w = fwidth( c );
  return vec3( floor( c ), 1.0 - smoothstep( 0.35, 1.0, max( w.x, w.y ) ) );
}
float hsPaint( float a ) {
  a *= ${f(SURFACE.gain)};
  return a <= ${f(SURFACE.knee)} ? a : ${f(SURFACE.knee)} + ${f(SURFACE.ceiling - SURFACE.knee)} * ( 1.0 - exp( -( a - ${f(SURFACE.knee)} ) / ${f(SURFACE.ceiling - SURFACE.knee)} ) );
}
// how charred the paint is here: 0 clean, 1 burnt through
float hsScar() {
  float s = 0.0;
  for ( int i = 0; i < ${SCARS}; i++ ) {
    if ( i >= uHsScarCount ) break;
    vec4 k = uHsScars[ i ];
    float d = distance( vHsPos, k.xyz ) / max( abs( k.w ), 0.001 );
    float ragged = d + 0.35 * ( hsNoise( vHsPos.zx * 0.9 + k.xy ) - 0.5 ) + 0.2 * ( hsNoise( vHsPos.zy * 3.1 + k.yz ) - 0.5 );
    s = max( s, 1.0 - smoothstep( 0.45, 1.0, ragged ) );
  }
  return s;
}`;
const FS_COLOUR = `
float hsRough = 0.0;
float hsBurn = 0.0;
if ( uHsOn > 0.5 ) {
  vec2 hsQ = hsPlane();
  vec3 hsA = hsCell( hsQ, vec2( ${f(SURFACE.field[0])}, ${f(SURFACE.field[1])} ) );
  vec3 hsB = hsCell( hsQ + 7.3, vec2( ${f(SURFACE.plate[0])}, ${f(SURFACE.plate[1])} ) );
  float hsFa = hsHash( hsA.xy ), hsFb = hsHash( hsB.xy + 19.7 );
  float hsTone = 1.0 + hsA.z * ${f(SURFACE.fieldDepth)} * ( hsFa - 0.5 ) + hsB.z * ${f(SURFACE.plateDepth)} * ( hsFb - 0.5 );
  float hsLean = hsA.z * ${f(SURFACE.hue)} * ( hsHash( hsA.xy + 51.1 ) - 0.5 ) * 2.0;
  // grime: broad stains, and streaks drawn aft
  float hsG = 0.6 * hsNoise( hsQ / vec2( 210.0, 130.0 ) ) + 0.4 * hsNoise( hsQ / vec2( 140.0, 9.0 ) + 3.1 );
  hsG = smoothstep( 0.42, 0.85, hsG ) * ${f(SURFACE.grime)};
  vec3 hsC = diffuseColor.rgb;
  float hsL = max( dot( hsC, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 );
  hsC *= hsPaint( hsL ) / hsL * hsTone * ( 1.0 - hsG );
  hsC *= vec3( 1.0 + hsLean, 1.0, 1.0 - hsLean );
  hsBurn = hsScar();
  hsC = mix( hsC, vec3( 0.022, 0.02, 0.019 ), hsBurn * 0.94 );
  diffuseColor.rgb = hsC;
  hsRough = hsA.z * ${f(SURFACE.rough[0])} * ( hsHash( hsA.xy + 77.7 ) - 0.5 ) + hsB.z * ${f(SURFACE.rough[1])} * ( hsHash( hsB.xy + 3.3 ) - 0.5 ) + hsG * 0.6;
}`;
const FS_ROUGH = `
roughnessFactor = clamp( mix( roughnessFactor + hsRough, 0.95, hsBurn ), 0.28, 1.0 );`;
const FS_METAL = `
metalnessFactor *= 1.0 - hsBurn;`;

export function surfaceShader({ vertexShader, fragmentShader }) {
  const swapped = { position: false, colour: false, rough: false, metal: false };
  const need = ['#include <common>', '#include <color_fragment>'];
  if (!vertexShader.includes('#include <begin_vertex>') || !vertexShader.includes('#include <common>') || !need.every((n) => fragmentShader.includes(n))) return { vertexShader, fragmentShader, swapped };
  const vs = vertexShader.replace('#include <common>', `#include <common>${VS_PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>${VS_MAIN}`);
  let fs = fragmentShader.replace('#include <common>', `#include <common>${FS_PARS}`).replace('#include <color_fragment>', `#include <color_fragment>${FS_COLOUR}`);
  swapped.position = swapped.colour = true;
  if (fs.includes('#include <roughnessmap_fragment>')) {
    fs = fs.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${FS_ROUGH}`);
    swapped.rough = true;
  }
  if (fs.includes('#include <metalnessmap_fragment>')) {
    fs = fs.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>${FS_METAL}`);
    swapped.metal = true;
  }
  return { vertexShader: vs, fragmentShader: fs, swapped };
}

// (1 on, 0 the paint as the file has it: a check's switch, shared by every hull)
export const SURFACE_ON = { value: 1 };
const scarsOf = (root) => root?.userData?.hullScars ?? null;

export function plateHull(root) {
  if (!root?.isObject3D) return 0;
  if (!root.userData.hullScars) {
    Object.defineProperty(root.userData, 'hullScars', { enumerable: false, configurable: true, value: { uHsScars: { value: Array.from({ length: SCARS }, () => new THREE.Vector4()) }, uHsScarCount: { value: 0 }, next: 0 } });
  }
  const scars = root.userData.hullScars;
  let taught = 0;
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (!m?.isMeshStandardMaterial || !SURFACE.names.test(m.name ?? '') || m.userData.hullSurface) continue;
      // (the mesh's place in the hull's own metres, whatever the hull is mounted in)
      const own = { uHsFrame: { value: new THREE.Matrix4().multiplyMatrices(inverse, o.matrixWorld) }, uHsOn: SURFACE_ON, uHsScars: scars.uHsScars, uHsScarCount: scars.uHsScarCount };
      const before = m.onBeforeCompile;
      const key = m.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) {
        before?.call(this, sh, r);
        const out = surfaceShader(sh);
        if (!out.swapped.colour) return;
        Object.assign(sh.uniforms, own);
        sh.vertexShader = out.vertexShader;
        sh.fragmentShader = out.fragmentShader;
      };
      m.customProgramCacheKey = function () {
        return `${key ? key.call(this) : ''}|hullSurface`;
      };
      Object.defineProperty(m.userData, 'hullSurface', { value: own, enumerable: false, configurable: true });
      m.needsUpdate = true;
      taught++;
    }
  });
  return taught;
}

const KINDS = { scorch: 1, hole: 1, fire: 1 };
export function scar(root, { kind = 'scorch', at, size } = {}) {
  const scars = scarsOf(root);
  if (!scars || !KINDS[kind] || !Array.isArray(at) || at.length < 3 || !at.every(Number.isFinite) || !(size > 0)) return false;
  // (a hole is burnt deeper than its rim: a scorch half again as wide round it reads as the rim)
  scars.uHsScars.value[scars.next % SCARS].set(at[0], at[1], at[2], kind === 'hole' ? size * 1.5 : size);
  scars.next++;
  scars.uHsScarCount.value = Math.min(SCARS, scars.next);
  return true;
}

export const turretAt = () => null;
