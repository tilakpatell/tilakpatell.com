// Every ship's engines alight with its throttle: the hero ship's, the
// traffic's and the hunters', as one draw. Each engine is a small glow
// across the mouth of its nozzle, its colour the ship's own, a
// paler core, flickering a little, and never smaller on the screen than
// three pixels (so a fighter far off still glints as it turns away).
//
// A second draw covers every exhaust on the map. Each ray through a jet
// picks up the sheath's cooler gas, its white heart and shock diamonds
// (flameFrag). Its length follows the throttle and boost (flameLength).
//
// What each one is comes from one spec (exhaustSpec.js): its drive's kind of
// fire, how long it takes to spool up and down, and how its plume answers the
// air round it (`air`, 0 vacuum … 1 sea level: a rocket's diamonds and tight
// column in air, a faint wide plume in vacuum, past a bright mouth). The
// glow's flicker is turbulence, noise over time, not a loop.
//
// ENGINE_CAP keeps a glow under the hull's brightness and a wake under
// 0.6 of its length. The heart and the boost can bloom. Boosting widens
// the jet and heats its diamonds, with the flame capped at three quarters
// of the ship (FLAME_CAP). The trail's wake stays under its own cap.
//
// HERO_ENGINES: { [kind]: [{ at: [x, y, z], r, colour }] }: the ships you
//   fly, in BUILT units inside their pivot (from where their plumes leave)
// ENGINES: { [kind]: [{ at, r, colour, box }] }: the traffic's and the
//   hunters', as shares of its model's box (`box`), nose +z, the radius a
//   share of its smaller side. A kind not listed has its engines guessed
//   (guessEngines); one listed empty has none
// enginesFor(kind, size) → that kind's engines in its model's own units
// guessEngines(size) → one engine in the middle of the stern face of a box
//   `size` ({ x, y, z }) whose nose is +z
// glowSize(throttle, boost, min, r) → an engine's half-size, pure:
//   max(min, r × (0.6 + 0.9 × throttle + 1.2 × boost))
// ENGINE_CAP: { length, luminance }: a plume's longest, as a share of the
//   ship's length, and an engine's brightest (linear luminance)
// plumeLength(throttle, boost, length) → how long the hero's plume is, in
//   the units of `length` (the ship's): a share of the cap, all of it boosting
// capPlume(look) → a trail.js look whose length at the boost's full stretch
//   (MAX_STRETCH) is the cap, with { cap: { length, peak } } for the trail
// enginePeak([r, g, b]) → an engine's luminance at its centre, glow and core
// BURN: { reach, wide, heat, glow, heart, diamonds }: the burn at the full
//   of the boost: how much further a flame reaches (times its cap: none), wider
//   a jet goes, hotter it burns, brighter its glow is let be (times
//   ENGINE_CAP's), and how much hotter its heart and harder its diamonds
// burnReach(boost) → how many times its cap a flame reaches, 1 unboosted
// burnHeat(throttle, boost) → how hot a flame burns (its shader's heat: 1 at
//   full throttle, past it boosting)
// glowCap(boost) → the brightest an engine's glow is let be
// flameLength(throttle, boost) → an uncapped flame's length in nozzle radii
// FLAME_HEART: how hot a flame's heart is
// createEngines({ parent, max, steps, clock, air }) → { add(kind, object, { size, list, aft, flame }) →
//   handle, set(handle, { throttle, boost, power, colour, list }), remove(handle), setAir(air), update(t,
//   camera, viewport), count, dispose }: a handle's `now` is where its flames
//   have got to ({ throttle, boost }: they follow what's set); `object` is what the engines ride
//   on (their places are in its space), `parent` where the one mesh is drawn;
//   `aft` which way its exhaust goes in that space ([0, 0, −1]: a model's nose
//   is +z), `flame: false` for none; `flames` is the exhausts' mesh. Both
//   meshes sit at the camera each update, their instances written round it.
//   `t` is the scene's clock for the flicker (still when the scene is);
//   how far a flame follows its throttle is timed on `clock` (seconds, the
//   page's own by default), which never stands still

import * as THREE from 'three';
import { FLICKER_GLSL, exhaustOf, plumeIn } from '../../lib/flight/exhaustSpec';
import { ENGINE_KINDS, blackbody, kindOf, plumeAt, temperatureAt } from '../../lib/flight/engineKinds';
import { MOUTH, hazeRadii, thrust } from '../../lib/flight/nozzle';
import { bankOf } from '../../lib/three/engineBank';
import { createPlumes } from './plumes';
import { FALCON_ENGINES, XWING_ENGINES } from './hulls';
import { DESTROYER_ENGINES, ENGINES as PLUMES } from './shipModels';
import { LENGTH } from './scale';

export const ENGINE_CAP = { length: 0.6, luminance: 0.8 };
// how far the scene stretches a plume at the boost's full (scene.js's
// updatePlumes: 1 + 1.3 × the streak)
export const MAX_STRETCH = 2.3;

export function plumeLength(throttle, boost, length = LENGTH) {
  if (throttle <= 0) return 0;
  const b = Math.max(0, Math.min(1, boost));
  return (ENGINE_CAP.length * length * (1 + (MAX_STRETCH - 1) * b)) / MAX_STRETCH;
}

export function capPlume(look, length = LENGTH) {
  const cap = ENGINE_CAP.length * length;
  return { ...look, length: Math.min(look.length, cap / MAX_STRETCH), cap: { length: cap, peak: ENGINE_CAP.luminance } };
}

// The Engine burn, at the full of the boost (the shader's vBurn.y)
export const BURN = Object.freeze({ reach: 0, wide: 0.45, heat: 0.6, glow: 1.2, heart: 0.6, diamonds: 2.6 });
const boostOf = (boost) => Math.max(0, Math.min(1, boost));
export const burnReach = (boost) => 1 + BURN.reach * boostOf(boost);
export const glowCap = (boost) => ENGINE_CAP.luminance * (1 + BURN.glow * boostOf(boost));

// the glow's core, as a share of its colour's brightest channel (FRAG below)
const CORE = 0.6;
export const enginePeak = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b + CORE * Math.max(r, g, b);

// A ship's handle on its bank (lib/three/engineBank.js), once its model has one: a model that loads after its
// handle is made (the RV's, the X-wing's) is looked for again (`seek`) till it has. A banked ship takes no disc
// across its mouths and no flame unless its kind of engine has a plume (lib/flight/engineKinds.js); a banked kind
// whose colour is its gas's (the RV's rocket) burns at its gas's temperature, a blackbody's, as long as its kind's
// plume in the air round it.
const FLAME_PEAK = 0.9; // (a gas flame's body at its brightest, before it is summed down its length)
const SEEK = 0.5; // (seconds between looks for a bank not yet found)
function bind(h, bank) {
  if (!bank) return;
  h.bank = bank;
  if (!h.plumed) h.flame = false;
  else if (ENGINE_KINDS[kindOf(h.kind)]?.temperature) h.gas = kindOf(h.kind);
}

const at = (list, r, colour, box = false) => list.map((p) => ({ at: [...p], r, colour, box }));

// (a ring of exhausts round the back of a saucer's rim)
const ring = (n, radius, z, r, colour, box = false) => Array.from({ length: n }, (_, i) => ({ at: [Math.cos(((i + 0.5) / n) * Math.PI - Math.PI) * radius, 0, z], r, colour, box }));

// The Falcon’s band is one slot round the back of a saucer, so its light is
// one light that follows the curve: BAND sections across it, evenly spaced
// from side to side and each as wide as the next is far (so their sheets of
// flame run together, engines.js’s `slot`), `high` tall, each where the stern
// is there. A section’s root isn’t square to the ship but lies along the
// stern (`slope`: how far aft it goes for each step across), so the roots
// join into the curve and not a staircase of flat ends. Only the middle and
// the two ends leave a wake (`wake`: shipExhaust.js). Its ends burn shorter
// than its middle (`share`: of the flame's length), so the sheet is a tongue
// of light off the stern and not a cut slab.
const FALCON_RIM = Math.hypot(FALCON_ENGINES[0][0], FALCON_ENGINES[0][2]);
const BAND = 13;
const BAND_ARC = 1.16; // radians of the stern it covers (hulls.js’s engineArc, short of its ends)
const BAND_TAPER = 0.4; // (how much shorter its ends burn than its middle)
// (how far apart two sections sit, in nozzle radii: each is a raised cosine across, out to this either side of it, so side by side they add up to one even light)
export const SHEET_PITCH = 2 * 0.9 * 0.95;
function falconBand(place, high) {
  const half = Math.sin(BAND_ARC / 2) * FALCON_RIM;
  const r = (2 * half) / (BAND - 1) / SHEET_PITCH;
  return Array.from({ length: BAND }, (_, i) => {
    const a = Math.asin((-half + (2 * half * i) / (BAND - 1)) / FALCON_RIM);
    const [fore, aft] = [place(a - 1e-3), place(a + 1e-3)];
    const u = (2 * i) / (BAND - 1) - 1; // (-1 at one end of the band, 1 at the other)
    return { at: place(a), r, colour: '#8fd0ff', box: false, heightRatio: high / r, slope: (aft[2] - fore[2]) / (aft[0] - fore[0]), wake: i === 0 || i === BAND - 1 || i === (BAND - 1) / 2, share: 1 - BAND_TAPER * u * u };
  });
}

// (the stand-in is built to the model's own box, so its mouths are the model's: one list for both)
function destroyerDrives() {
  const { big, bigR, small, smallR } = DESTROYER_ENGINES;
  return [...at(big, bigR, '#bfe4ff'), ...at(small, smallR, '#bfe4ff')];
}

// saucer.glb's dimensions and rear openings, before either fit.
export const CRUISER_CAN = { width: 8.532, height: 4.085, radius: 0.4, colour: '#50dfff' };
export const HERO_ENGINES = {
  // The Falcon’s broad, shallow sublight band (hulls.js), as the sections of
  // one light round the curve of its stern (falconBand).
  falcon: falconBand((a) => [Math.sin(a) * FALCON_RIM, 0, Math.cos(a) * FALCON_RIM], 0.005),
  xwing: at(XWING_ENGINES, 0.012, '#ff6a3c'),
  rv: at(PLUMES.rv, 0.0095, '#ffb060'),
  cruiser: at([[0, 0, 0.162]], 0.03, CRUISER_CAN.colour),
  // The Star Destroyer’s drives, measured from its model (shipModelsCore.js’s
  // DESTROYER): three great bells and four small ones between them, blue-white.
  destroyer: destroyerDrives(),
};

// The flight models are centred, scaled and turned at mount (shipModelsCore).
// These mouths are measured in the fitted pivot. The GLBs have no nozzle sockets.
export const MOUNTED_ENGINES = {
  // (the hero X-wing's four glow discs, galaxy/hero/xwing.glb, measured on the
  // hull: ±1.494 across, 0.749 over and 0.783 under its middle, mouths 5.61
  // behind it, on a hull 12.262 long; the nozzle as wide as the game's was)
  xwing: at([0.749, -0.783].flatMap((y) => [-1, 1].map((sx) => [sx * 1.494, y, 5.611].map((v) => (v * 0.36) / 12.262))), 0.0085, '#ff6a3c'),
  // (the model's stern is flatter than the built hull's circle: its middle at 0.132, 0.123 where the old three sections' outer two sat)
  falcon: falconBand((a) => [Math.sin(a) * FALCON_RIM, -0.0031, 0.132 - 0.009 * ((1 - Math.cos(a)) / (1 - Math.cos(0.42)))], 0.0052),
  destroyer: destroyerDrives(),
};

export const ENGINES = {
  // by hand where its engines aren't one in the middle of its stern, or its
  // glow isn't the guess's
  // (the hero X-wing's, as MOUNTED_ENGINES has them, on a hull 1 long, nose +z)
  xwing: at([0.749, -0.783].flatMap((y) => [-1, 1].map((sx) => [(sx * 1.494) / 12.262, y / 12.262, -5.611 / 12.262])), 0.024, '#ff6a3c', true),
  tie: at([[0, 0, -0.3]], 0.25, '#ff8a6a', true),
  interceptor: at([[0, 0, -0.3]], 0.22, '#ff8a6a', true),
  tiebomber: at([[-0.22, 0, -0.45], [0.22, 0, -0.45]], 0.18, '#ff8a6a', true),
  // (the owner's A-wing, galaxy/hero/awing.glb: its two pods' mouths measured
  // on the hull, 0.324 either side of its middle and 0.05 under it, 0.12 across,
  // on a hull 2 long, docs/assets/awing.md)
  awing: at([[-0.162, -0.025, -0.5], [0.162, -0.025, -0.5]], 0.06, '#9fd8ff', true),
  ywing: at([[-0.35, 0, -0.5], [0.35, 0, -0.5]], 0.14, '#ff9a6a', true),
  slave1: at([[-0.2, -0.3, -0.5], [0.2, -0.3, -0.5]], 0.14, '#ffb36a', true),
  corvette: at([[-0.25, 0, -0.5], [0.25, 0, -0.5], [0, 0.3, -0.5], [0, -0.3, -0.5]], 0.12, '#ff7f6a', true),
  // (the model's three great bells, low on its stern: a quarter of its height under its middle)
  destroyer: at([[-0.2, -0.25, -0.5], [0.2, -0.25, -0.5], [0, -0.25, -0.5]], 0.1, '#9fd8ff', true),
  // (Rick's saucer, glbFleet.js: its two cans, rickmorty/cruiser3dCore.js's CANS)
  councilship: at([-1, 1].map((side) => [side * 3.57 / CRUISER_CAN.width, 0.006 / CRUISER_CAN.height, -1.66 / 6.919]), CRUISER_CAN.radius / CRUISER_CAN.height, CRUISER_CAN.colour, true),
  saucer: ring(4, 0.45, -0.3, 0.1, '#7dff9a', true),
  federation: ring(3, 0.35, -0.48, 0.1, '#7dff9a', true),
  // no jets: a balloon goes by the wind, a Meeseeks floats
  balloon: [],
  meeseeks: [],
  birdperson: [],
};

// the colour of a guessed engine: the side's own light
const GUESS = '#ffc080';

export function guessEngines(size) {
  const s = size ?? { x: 1, y: 1, z: 1 };
  return [{ at: [0, 0, -s.z / 2], r: 0.18 * Math.min(s.x, s.y), colour: GUESS }];
}

export function enginesFor(kind, size = null) {
  const list = ENGINES[kind];
  if (!list) return guessEngines(size);
  const s = size ?? { x: 1, y: 1, z: 1 };
  return list.map((e) => (e.box ? { at: [e.at[0] * s.x, e.at[1] * s.y, e.at[2] * s.z], r: e.r * Math.min(s.x, s.y), colour: e.colour } : e));
}

// how bright an engine burns, 0.35 idle to 1 at full throttle and 1.5 boosting
export const burn = (throttle, boost) => 0.35 + 0.65 * throttle + 0.5 * boost;
export const burnHeat = (throttle, boost) => (burn(throttle, boost) / 1.5) * (1 + BURN.heat * boostOf(boost));

export function glowSize(throttle, boost, min = 0.004, r = 1) {
  return Math.max(min, r * (0.6 + 0.9 * throttle + 1.2 * boost));
}

// a flame's length in its nozzle's radii: a pilot light idling, a jet at
// full throttle, an afterburner boosting
export const flameLength = (throttle, boost) => 3 + 10 * Math.max(0, Math.min(1, throttle)) + 14 * Math.max(0, Math.min(1, boost));
// the longest a flame is, as a share of its ship: three quarters of it at the
// full of the boost, a little over a third at full throttle (the wake behind
// it, trail.js, runs on to ENGINE_CAP.length)
export const FLAME_CAP = 0.75;

// The flame's heart, alone, is hotter than the cap: a third of a nozzle wide,
// over the bloom's threshold, so a jet has a white-hot middle and glows as one
// (the owner's later word: an exhaust has to look like an exhaust). Its
// sheath, and the wide glow round the nozzle, stay under ENGINE_CAP.
export const FLAME_HEART = 2.6;

// What kind of fire it is: [how ragged its edge and how much it boils, how
// tightly it holds its width (under 1 it spreads as it goes), how hard its
// shock diamonds stand, how much it corkscrews], and how long it is beside a
// jet. Which a ship burns is its drive's (exhaustSpec.js's DRIVES).
//   jet     a hard, clean burn with diamonds in it
//   slot    the Falcon's broad band: not jets but one sheet of light off the
//           whole of it, its sections adding up to one light (the shader's
//           sheet): a white face at the grille, a soft body thickening and
//           cooling down it, frayed at its end, faint shock lines boosting
//           (its corkscrew is −1: the shader's word for a sheet)
//   rocket  a solid booster: wide, boiling, ragged, spreading as it goes
//   ion     a thin, steady needle, half as long again
//   pulse   a repulsor's push: a short, soft tongue off the back of its disc
//   plasma  portal fluid: a green corkscrew that never sits still
export const FLAME_STYLES = {
  jet: { shape: [0.34, 1, 1, 0], long: 1 },
  slot: { shape: [0.4, 1, 0.5, -1], long: 1.25 },
  rocket: { shape: [0.95, 0.62, 0.3, 0], long: 1.15 },
  ion: { shape: [0.07, 1.7, 0, 0], long: 1.5 },
  pulse: { shape: [0.22, 1.2, 0, 0], long: 0.5 },
  plasma: { shape: [0.6, 0.9, 0, 1], long: 1.1 },
  cruiser: { shape: [0.38, 1.25, 0.65, 0.45], long: 1 }, // coiling plasma with standing shocks
};
export const flameStyle = (name) => FLAME_STYLES[name] ?? FLAME_STYLES.jet;
// How a flame follows the throttle: it swells up to it and sinks back, never
// steps. `up` and `down` are how long it takes, in seconds (it lights quicker
// than it dies): the drive's spool (exhaustSpec.js's), longer the bigger the
// ship; it starts from rest and arrives at rest (follow, below), so a key
// pressed is a flame growing, not one a third longer the next frame. A boost
// lighting runs a little long while it's growing fastest (KICK).
const FOLLOW = { up: 0.34, down: 0.6 }; // (the kick's measure: a fighter's)
const KICK_AT = 2 / (Math.E * FOLLOW.up); // (how fast a boost grows at its fastest, a share a second)
// (a critically damped spring to `target`, good at any frame time: Game Programming Gems 4's smooth damp)
function follow(now, key, target, dt, spool = FOLLOW) {
  const w = 2 / (target > now[key] ? spool.up : spool.down);
  const x = w * dt;
  const k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const away = now[key] - target;
  const step = (now.rate[key] + w * away) * dt;
  now.rate[key] = (now.rate[key] - w * step) * k;
  now[key] = target + (away + step) * k;
}

// The room a flame is drawn in, in its own units: a nozzle's radius across
// (x, y) and its whole length along z, 0 at the nozzle and 1 at its tip. The
// flame is the light in that room, not a skin round it: the shader looks
// through the room along each pixel's line of sight and adds up what's there
// (flameFrag), so it's a jet from the side, a bright mouth from dead astern
// and right from anywhere between.
const ROOM = 2.2; // half the room's width, in nozzle radii (a rocket's fire spreads)
const ROOM_BACK = -0.03;
function flameGeometry(max) {
  const geo = new THREE.BoxGeometry(ROOM * 2, ROOM * 2, 1 - ROOM_BACK).translate(0, 0, (1 + ROOM_BACK) / 2);
  // each flame's kind of fire (FLAME_STYLES' shape) and its burn: [heat, boost, surge, gas phase]
  geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aBurn', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
  return geo;
}

const FLAME_VERT = /* glsl */ `
attribute vec4 aStyle;
attribute vec4 aBurn;
varying vec3 vColour;
varying vec3 vAt;
varying vec3 vEye;
varying vec4 vStyle;
varying vec4 vBurn;
varying float vLong;
varying float vHeight;
varying float vSeed;
varying float vBand;
varying float vVisibility;
void main() {
  vColour = instanceColor;
  vStyle = aStyle;
  vBurn = aBurn;
  mat4 mv = modelViewMatrix * instanceMatrix;
  vAt = position;
  // (the eye in the flame's own room: one inverse a corner, eight corners a flame)
  vEye = inverse(mv)[3].xyz;
  // The dimensions of the jet in units of its nozzle's half-width.
  // (across it, not along it: a band's section leans along its stern)
  vec3 along = normalize(mv[2].xyz);
  float radius = max(length(mv[0].xyz - along * dot(mv[0].xyz, along)), 1e-6);
  vLong = length(mv[2].xyz) / radius;
  vHeight = length(mv[1].xyz) / radius;
  // Fade as the camera approaches the room. Once the eye is inside, the
  // front faces disappear, so the flame has already faded to zero.
  vec3 nearWall = vec3(-${ROOM.toFixed(2)}, -${ROOM.toFixed(2)}, ${ROOM_BACK.toFixed(2)});
  vec3 farWall = vec3(${ROOM.toFixed(2)}, ${ROOM.toFixed(2)}, 1.0);
  vec3 clearance = max(max(nearWall - vEye, vEye - farWall), 0.0);
  vVisibility = smoothstep(0.25, 1.25, length(clearance * vec3(1.0, vHeight, vLong)));
  vSeed = float(gl_InstanceID) * 1.618;
  // (a sheet's place in its band, in nozzle radii: its streaks run on from its neighbour's)
  vBand = float(gl_InstanceID) * ${SHEET_PITCH.toFixed(3)};
  gl_Position = projectionMatrix * mv * vec4(position, 1.0);
}`;

const flameFrag = (steps) => /* glsl */ `
uniform float uTime;
varying vec3 vColour;
varying vec3 vAt;
varying vec3 vEye;
varying vec4 vStyle; // how ragged, how tight, its diamonds, its corkscrew
varying vec4 vBurn; // how hard it burns, how much of that is the boost, and how fast it's growing (-1 dying back to 1), and the gas phase
varying float vLong;
varying float vHeight;
varying float vSeed;
varying float vBand;
varying float vVisibility;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
// (the gas itself: lumps of it, carried down the jet)
float lumps(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}

// The Falcon's band: a sheet of light off one long slot, its sections the
// pieces of it. Across, each section is a raised cosine as wide as two of
// them are apart, so side by side they add up to one even light (and the
// band's ends fade out over a section's width); the gas carries them
// sideways together (its lumps are read across the band, bx, not the
// section), so the light wanders without a seam. Up and down it is soft:
// the slot's height leaving the grille, thickening as it mixes. Along it, a
// white-hot face at the grille narrowing to a thread, then a blue body that
// cools, thins and frays at a ragged end; the grille's vanes streak it
// faintly near the slot and are lost as the gas mixes. It grows and dies as
// a jet does: a churning front pushed ahead as it comes up, its root going
// first as it's let go. Boosting, it stands in faint shock lines across it.
// (plain: the same light with no gas in it and across the whole band, for
// how much of the band’s light a look goes through, in main())
vec3 sheet(vec3 p, float plain) {
  float z = p.z;
  if (z < ${ROOM_BACK.toFixed(2)} || z > 1.0 || abs(p.y) > ${ROOM.toFixed(2)}) return vec3(0.0);
  z = max(z, 0.0);
  float s = z * vLong;
  float heat = vBurn.x;
  float flow = vBurn.w;
  float grow = max(vBurn.z, 0.0);
  float die = max(-vBurn.z, 0.0);
  float mixing = smoothstep(0.0, 0.4, z);
  float front = grow * smoothstep(0.4, 0.9, z);
  float bx = p.x + vBand;
  float coarseS = 0.5;
  float fineS = 0.5;
  float vanes = 0.5;
  float win = 1.0;
  if (plain < 0.5) {
    coarseS = lumps(vec3(bx * 0.55, p.y * 0.55 * vHeight, s * 0.3 - flow * 0.3) + 3.7);
    ${steps > 8 ? 'fineS = lumps(vec3(bx * 1.7, p.y * 1.7 * vHeight, s * 0.8 - flow * 0.8) + coarseS * 1.4 + 23.0);' : 'fineS = coarseS;'}
    vanes = lumps(vec3(bx * 1.5, 0.0, s * 0.07 - flow * 0.07));
    float across = (p.x + mixing * (0.55 + 0.6 * front) * (coarseS - 0.5)) / ${SHEET_PITCH.toFixed(3)};
    win = abs(across) < 1.0 ? cos(across * 1.5707963) : 0.0;
    win *= win;
  }
  // (its height in the slot's own half-heights: one at the grille, nearly two at its end; boosting, more)
  float hy = 1.0 + (0.6 + 0.5 * vBurn.y + 0.5 * front) * smoothstep(0.0, 1.0, z);
  float yy = (p.y - 0.35 * mixing * (fineS - 0.5)) / hy;
  float prof = exp(-yy * yy * 1.8);
  float cooling = exp(-z * (2.4 - 0.9 * heat)) / hy;
  float end = 1.0 - smoothstep(0.42 + 0.35 * (coarseS - 0.5) * (0.6 + grow), 1.0, z + (0.12 + 0.2 * grow) * (fineS - 0.5));
  float lift = mix(1.0, smoothstep(0.0, 0.32, z + 0.12 * (coarseS - 0.5)), 0.8 * die);
  float striate = mix(1.0, 0.7 + 0.6 * vanes, 0.35 * (1.0 - mixing * 0.7));
  float mottle = mix(1.0, 0.35 + 1.3 * fineS, mixing * (0.3 + 0.7 * vStyle.x));
  float sheathS = 0.62 * win * prof * cooling * end * lift * striate * mottle * (1.0 + 0.45 * front);
  // the grille's white face: the slot's own height, narrowing to a thread a
  // few radii down (further the harder it burns), gone first as it dies
  float coreLen = min(vLong * 0.45, 1.4 + 3.6 * heat + 3.0 * vBurn.y) * (1.0 - 0.7 * die);
  float hc = 0.22 + 0.5 * max(0.0, 1.0 - s / max(coreLen, 1e-3));
  float heartS = win * exp(-p.y * p.y / (hc * hc)) * (1.0 - smoothstep(coreLen * 0.25, coreLen, s)) * (0.75 + 0.45 * vanes) * lift;
  // boosting, the shock lines a driven slot stands in itself: lines across
  // the sheet, one every couple of radii, each fainter than the last
  float spacing = 1.8 + 1.2 * vBurn.y;
  float k = s / spacing - 0.6;
  float kn = (fract(k) - 0.5) * spacing / 0.6;
  float node = exp(-kn * kn) * step(0.0, k) * (1.0 - plain);
  float fadeK = exp(-s / (spacing * (1.0 + 0.9 * vBurn.y))) * (1.0 - smoothstep(coreLen * 1.1, coreLen * 2.0, s));
  heartS += node * fadeK * win * exp(-p.y * p.y * 2.5) * vStyle.z * smoothstep(0.4, 0.8, heat) * (0.15 + 0.4 * vBurn.y);
  return vec3(sheathS, heartS, sheathS * (1.0 - z) * (1.0 - z));
}

// the light at a point of the room: (its sheath, its heart, the sheath's new fire)
// A jet is a plume, not a cone: out of the nozzle a white-hot core (the gas
// not yet mixed with the nothing round it) narrows to a point a few nozzles
// down, its shock diamonds standing in it; round it the plume widens a little
// as it goes (more for a loose fire, hardly at all for an ion needle), cools
// and thins, and frays out at its end in rags of gas rather than drawing to a
// point. The gas is carried aft (the lumps move down it, quicker the harder it
// burns), smooth leaving the nozzle and rougher as it mixes further down.
vec3 flame(vec3 p) {
  float z = p.z;
  // (it starts inside the nozzle, not at its lip: a flame cut off square at the mouth hangs behind its engine)
  if (z < ${ROOM_BACK.toFixed(2)} || z > 1.0) return vec3(0.0);
  z = max(z, 0.0);
  float s = z * vLong; // nozzle radii from the nozzle
  float ragged = vStyle.x;
  float tight = vStyle.y;
  float heat = vBurn.x;
  if (vStyle.w < -0.5) return sheet(p, 0.0);
  // the gas, carried down the jet: big slow lumps, and a finer churn warped by them
  float flow = vBurn.w;
  vec3 q = vec3(p.x * 0.9, p.y * 0.9 * vHeight, s * 0.32 - flow * 0.32) + vSeed;
  float coarse = lumps(q);
  ${steps > 8 ? 'float fine = lumps(vec3(p.x * 2.1, p.y * 2.1 * vHeight, s * 0.75 - flow * 0.75) + coarse * 1.6 + 11.0 + vSeed);' : 'float fine = coarse;'}
  float mixing = smoothstep(0.0, 0.4, z); // (smooth out of the nozzle, rougher as it mixes)
  // a flame growing pushes a churning front ahead of it, wider and rougher;
  // one dying back lifts off its nozzle, its core going first
  float grow = max(vBurn.z, 0.0);
  float die = max(-vBurn.z, 0.0);
  // portal fluid winds round its axis: a little sway of its middle, and the
  // light in bands twisting down it
  float twist = max(vStyle.w, 0.0);
  float wind = s * 0.9 - uTime * 11.0 + vSeed;
  vec2 mid = twist * 0.18 * smoothstep(0.0, 0.3, z) * vec2(cos(wind), sin(wind));
  vec2 xy = p.xy - mid;
  float r = length(xy);
  // the plume's edge: as wide as the mouth leaving it, a little proud of it
  // just out (a jet is harder than the nothing it's let into), widening down
  // it as it mixes, a loose fire faster; pulled about by the lumps
  float spreadRate = mix(0.11, 0.012, clamp((tight - 0.6) / 1.1, 0.0, 1.0));
  float bulge = 0.12 * smoothstep(0.0, 1.2, s) * (1.0 - smoothstep(1.2, 4.0, s));
  float rp = min(1.0 + bulge + spreadRate * s, 2.0);
  // (and as the gas runs out at its end it draws in: a soft rag, not a square end)
  float spent = smoothstep(0.5, 1.0, z);
  float front = grow * smoothstep(0.45, 0.85, z);
  float edgeR = rp * mix(1.0, 0.45, spent * (1.0 - 0.7 * front)) * (1.0 + mixing * (ragged * 0.55 + 0.08 + 0.5 * front) * (coarse - 0.5)) * (1.0 + 0.35 * front);
  float d = r / edgeR;
  // its body: clear fire up to an edge that burns (its skin the brightest of
  // its sheath), mottled as it mixes
  float inside = 1.0 - smoothstep(0.62, 1.05, d);
  float skin = smoothstep(0.35, 0.9, d) * inside;
  float mottle = mix(1.0, 0.45 + 1.1 * fine, mixing * (0.35 + 0.65 * ragged));
  // it cools and thins as it goes, and its end frays: the gas runs out at a
  // ragged line, not a point
  // (spread wider, the same light is thinner: as much of it across a wider plume)
  float cooling = exp(-z * (2.5 - 0.9 * heat)) / (rp * rp);
  float end = 1.0 - smoothstep(0.45 + 0.3 * (coarse - 0.5) * (0.6 + ragged + grow), 1.0, z + (0.14 + 0.2 * grow) * (fine - 0.5));
  float lift = mix(1.0, smoothstep(0.0, 0.3, z + 0.1 * (coarse - 0.5)), 0.75 * die);
  float sheath = (0.5 * inside + 0.22 * skin) * cooling * end * mottle * lift * (1.0 + 0.4 * front);
  // the light in portal fluid's bands, twisting down it
  float ang = atan(xy.y, xy.x);
  float bands = 0.5 + 0.5 * cos(2.0 * ang - s * 0.75 + uTime * 9.0 + coarse * 2.5);
  sheath *= mix(1.0, 0.3 + 1.25 * bands, twist * mixing);
  // the core: white-hot, as wide as the mouth leaving it, narrowing to a
  // point a few nozzles down (longer the harder it burns), gone in a pilot light
  float coreLen = min(vLong * 0.26, 1.6 + 4.2 * heat + 2.5 * vBurn.y) * (tight > 1.4 ? 1.4 : 1.0) * (1.0 - 0.6 * die);
  // (an ion drive's a needle: its core a thread down the middle)
  float rc = (tight > 1.4 ? 0.22 : 0.6) * max(0.0, 1.0 - s / max(coreLen, 1e-3));
  float heart = (1.0 - smoothstep(max(rc - 0.12, 0.0), rc + 0.22, r)) * step(s, coreLen) * (0.8 + 0.3 * fine);
  // and a faint hot line down the plume past it
  heart += exp(-d * d * 14.0) * cooling * end * 0.22 * smoothstep(coreLen * 0.6, coreLen, s);
  // the diamonds a hard-driven jet stands in itself: bright discs across its
  // core, one every couple of nozzle radii (further apart boosting), each
  // fainter than the last; none in a pilot light, none past the core's few
  float spacing = 1.7 + 1.1 * vBurn.y;
  float k = s / spacing - 0.55;
  float kn = (fract(k) - 0.5) * spacing / 0.32; // (squared by a product: GLSL's pow of a negative is undefined)
  float node = exp(-kn * kn) * step(0.0, k);
  float fade = exp(-s / (spacing * (1.1 + 0.8 * vBurn.y))) * (1.0 - smoothstep(coreLen * 1.4, coreLen * 2.2, s));
  float discR = 0.62 * max(0.0, 1.0 - s / (coreLen * 2.4 + 1e-3));
  heart += node * fade * (1.0 - smoothstep(max(discR - 0.15, 0.0), discR + 0.2, r)) * vStyle.z * smoothstep(0.35, 0.75, heat) * (1.6 + ${BURN.diamonds.toFixed(2)} * vBurn.y);
  // Only the cruiser's plasma has both twist and shocks. Two opposing
  // cones meet at each bright knot. Their spacing grows with the boost.
  if (twist > 0.0 && vStyle.z > 0.0) {
    float cone = abs(fract(k) - 0.5) * 1.12;
    float shock = 1.0 - smoothstep(0.025, 0.19, abs(r - cone));
    heart += shock * smoothstep(0.3, 0.8, heat) * (0.55 + vBurn.y) * end * exp(-2.2 * z) * lift;
    return vec3(sheath, heart, sheath * (1.0 - z) * (1.0 - z) * (0.75 - skin * 0.55));
  }
  // (and how much of the sheath is fresh out of the nozzle, for its colour)
  return vec3(sheath, heart, sheath * (1.0 - z) * (1.0 - z));
}

void main() {
  if (vVisibility <= 0.0) discard;
  vec3 rd = normalize(vAt - vEye);
  // The visible front face is the ray's entry point. March from it in
  // nozzle space to keep the samples stable even far out in the map.
  vec3 wall = mix(vec3(-${ROOM.toFixed(2)}, -${ROOM.toFixed(2)}, ${ROOM_BACK.toFixed(2)}), vec3(${ROOM.toFixed(2)}, ${ROOM.toFixed(2)}, 1.0), step(vec3(0.0), rd));
  vec3 toExit = abs(wall - vAt) / max(abs(rd), vec3(1e-9));
  // A ray parallel to a wall can only leave through one of the other walls.
  toExit = mix(vec3(1e9), toExit, greaterThanEqual(abs(rd), vec3(1e-8)));
  float dt = min(toExit.x, min(toExit.y, toExit.z)) / ${steps.toFixed(1)};
  // (each pixel starts a different way into its first step: steps a few samples wide never show as bands)
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 p = vAt + rd * dt * jitter;
  vec3 lit = vec3(0.0);
  for (int i = 0; i < ${steps}; i++) {
    lit += flame(p);
    p += rd * dt;
  }
  // (a step's length in nozzle radii: the room is its flame's length deep)
  vec3 stride = rd * dt;
  lit *= length(stride * vec3(1.0, vHeight, vLong));
  // light through fire: thin at its skin, full through its middle, and no
  // more than full however far down it the look is
  // A sheet's sections are drawn one by one and added, so each burns as its
  // share of the whole band's light along the look, not as a light of its
  // own, and the band fills as one: each filling alone was a comb of
  // streaks, and seen edge on, through all of them, a white ball. The whole
  // is the band's smooth light along the whole of the look through the
  // sheet, past this section's room (no further across than the band is
  // wide), the same whichever section reads it.
  vec2 band = lit.xy;
  if (vStyle.w < -0.5) {
    vec2 ty = (vec2(-${ROOM.toFixed(2)}, ${ROOM.toFixed(2)}) - vAt.y) / (abs(rd.y) > 1e-6 ? rd.y : 1e-6);
    vec2 tz = (vec2(${ROOM_BACK.toFixed(2)}, 1.0) - vAt.z) / (abs(rd.z) > 1e-6 ? rd.z : 1e-6);
    float tIn = max(max(min(ty.x, ty.y), min(tz.x, tz.y)), -length(vAt - vEye)); // (not behind the eye)
    float tOut = min(max(ty.x, ty.y), max(tz.x, tz.y));
    tOut = min(tOut, tIn + ${(BAND * SHEET_PITCH).toFixed(2)} / max(abs(rd.x), 1e-6));
    float span = max(tOut - tIn, 0.0) / 6.0;
    vec2 whole = vec2(0.0);
    for (int i = 0; i < 6; i++) whole += sheet(vAt + rd * (tIn + (float(i) + 0.5) * span), 1.0).xy;
    band = whole * length(rd * span * vec3(1.0, vHeight, vLong));
  }
  vec2 part = vStyle.w < -0.5 ? lit.xy / max(band, vec2(1e-5)) : vec2(1.0);
  float body = part.x * (1.0 - exp(-band.x * 2.1));
  float hotAll = 1.0 - exp(-band.y * 2.4);
  float hot = part.y * hotAll;
  float level = max(vColour.r, max(vColour.g, vColour.b));
  vec3 tint = vColour / max(level, 1e-4);
  // fire cools as it goes: its own colour fresh out of the nozzle, deeper
  // (its colour squared: the pale gone out of it) and dimmer down its tail
  float fresh = clamp(lit.z / max(lit.x, 1e-4) * 1.7, 0.0, 1.0);
  vec3 cool = tint * tint * 0.62;
  // Cyan gas cools to violet along its skin. A custom paint still sets the tint.
  if (vStyle.w > 0.0 && vStyle.z > 0.0) {
    cool = mix(cool, vec3(0.38, 0.065, 1.0), 0.85 * smoothstep(0.1, 0.8, tint.b - tint.r));
    tint = mix(tint, vec3(0.35, 0.86, 1.0), 0.32 * hot);
  }
  vec3 flameColour = level * mix(cool, mix(tint, vec3(1.0), 0.18) * 1.35, fresh);
  // the heart goes with how hard it burns (none to speak of idling), and a
  // little of the fire's colour stays in it at its rim
  vec3 heart = mix(tint, vec3(1.0), 0.25 + 0.4 * hotAll * hotAll) * hot * ${FLAME_HEART.toFixed(2)} * smoothstep(0.08, 0.6, level) * (1.0 + ${BURN.heart.toFixed(2)} * vBurn.y);
  // a burning thing never holds quite still: a shimmer of its own, quicker the harder it burns
  float seed = vStyle.w < -0.5 ? 0.0 : vSeed; // (a band's sections flicker as one light)
  float flick = 1.0 + (0.035 + 0.03 * vBurn.x) * sin(uTime * 22.0 + vBurn.w + seed * 3.1) * sin(uTime * 13.7 + seed);
  gl_FragColor = vec4((flameColour * body + heart) * flick * vVisibility, 1.0);
}`;

// (three declares instanceMatrix and instanceColor for an instanced mesh's shader)
// (the glow's flicker's depth: a sublight drive's, exhaustSpec.js's DRIVES.ion turbulence, and a little over)
const FLICK = 0.08;
const VERT = /* glsl */ `
uniform float uTime;
${FLICKER_GLSL}
uniform float uMinPx; // the least half-size on the screen, in the drawing's pixels
uniform float uHalfH; // half the drawing's height, in its pixels
varying vec2 vUv;
varying vec3 vColour;
varying float vFlick;
void main() {
  vUv = position.xy;
  vColour = instanceColor;
  // where the engine is, and its half-size (the matrix's scale)
  mat4 nozzle = modelViewMatrix * instanceMatrix;
  vec4 mv = nozzle[3];
  float size = length(nozzle[0].xyz);
  // three pixels at least: what that size is on the screen, raised to it
  float px = size * projectionMatrix[1][1] * uHalfH / max(-mv.z, 1e-4);
  float floorScale = max(1.0, uMinPx / max(px, 1e-6));
  // a flicker of its own, turbulence (exhaustSpec.js's flicker): value noise
  // in three octaves whose frequencies share no period, so it never repeats
  // (gl_InstanceID: no attribute for its seed)
  vFlick = 1.0 + ${FLICK.toFixed(2)} * exhaustFlicker(uTime, float(gl_InstanceID));
  // Project the aperture in its own plane: edge-on the glow narrows and
  // a banking ship carries the long axis of a slot nozzle with it.
  mv.xyz += (nozzle[0].xyz * position.x + nozzle[1].xyz * position.y) * floorScale;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vColour;
varying float vFlick;
void main() {
  float d = dot(vUv, vUv);
  if (d > 1.0) discard;
  // a soft glow in its colour and a paler core, held under the bloom's
  // threshold (its colour carries how hard it's burning, capped: dim at idle)
  float level = max(vColour.r, max(vColour.g, vColour.b));
  // the mouth seen into: the throat hottest, falling off along the bell's inner wall to a dark lip at its edge
  // (no soft disc spilling past the nozzle onto the stern: the light there is the nozzle's own, spaceLight.js)
  float wall = smoothstep(1.0, 0.82, sqrt(d));
  float glow = wall * (0.1 + 0.9 * exp(-d * 4.5)) * 0.45; // (the rim the drive's blue, the throat toward white: under the film's white)
  float core = exp(-d * 18.0) * ${CORE.toFixed(2)} * level;
  gl_FragColor = vec4((vColour * glow + vec3(core)) * vFlick, 1.0);
}`;

const AFT = [0, 0, -1]; // (a model's nose is +z: glbFleet.js)
const AHEAD = new THREE.Vector3(0, 0, 1); // the flame's own axis

// (`steps`: how many samples the look through a flame takes; fewer on a phone)
// (the flames' own clock, in seconds: a scene's `t` stands still under less
// motion and at the quality floor, while the ship still flies and its throttle moves)
const wallClock = () => performance.now() / 1000;

export function createEngines({ parent, max = 256, steps = 12, clock = wallClock, air = 0 } = {}) {
  const geo = new THREE.PlaneGeometry(2, 2);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uTime: { value: 0 }, uMinPx: { value: 1.5 }, uHalfH: { value: 360 } },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, max);
  mesh.count = 0;
  mesh.frustumCulled = false; // (its instances are anywhere: the matrices place them)
  mesh.renderOrder = 4;
  mesh.name = 'engines';
  mesh.setColorAt(0, new THREE.Color());
  parent?.add(mesh);
  // the exhausts, one draw for every flame
  const flameGeo = flameGeometry(max);
  const styles = flameGeo.attributes.aStyle;
  const burns = flameGeo.attributes.aBurn;
  let last = null; // the last frame's time on `clock`, for how far each flame has followed its throttle
  // (the room's near walls are what's drawn, so a hull in front of a flame hides it and the
  // engine a flame comes out of doesn't: its far wall is inside the nozzle, behind the engine's own face)
  const flameMat = new THREE.ShaderMaterial({ vertexShader: FLAME_VERT, fragmentShader: flameFrag(Math.max(4, Math.round(steps))), uniforms: { uTime: mat.uniforms.uTime }, side: THREE.FrontSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, max);
  flames.count = 0;
  flames.frustumCulled = false;
  flames.renderOrder = 4;
  flames.name = 'exhausts';
  flames.setColorAt(0, new THREE.Color());
  parent?.add(flames);
  // (the plumes solved in Houdini, a draw a kind of engine: plumes.js. A ship that takes one draws it in place of its flame)
  const plumes = createPlumes({ parent, max, steps });
  const live = new Set();
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const fcol = new THREE.Color();
  const inv = new THREE.Matrix4();
  const relative = new THREE.Matrix4();
  const rotation = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const eye = new THREE.Vector3(); // (the camera, in the parent's space: where the batch is drawn from)
  return {
    mesh,
    flames,
    plumes,
    add(kind, object, { list = null, size = null, aft = AFT, flame = true, style = null } = {}) {
      // A fleet model with its own luminous nozzles needs no guessed
      // plume. Its stand-in still takes the ordinary batch while loading.
      if (object.userData?.ownExhaust && !list) list = [];
      // (`long`: the ship's own length in its units, for the cap on its flames)
      const aim = new THREE.Quaternion().setFromUnitVectors(AHEAD, new THREE.Vector3(...aft).normalize());
      const spec = exhaustOf(kind);
      // A ship whose engines are a bank on its own model (lib/three/engineBank.js) takes no disc across its
      // mouths: the glow is on its bells' own faces, and this only tells the bank its thrust. No flame either,
      // unless its kind of engine has a plume (lib/flight/engineKinds.js).
      const h = { kind, object, bank: null, gas: null, plumed: ENGINE_KINDS[kindOf(kind) ?? 'ion']?.plume !== false, list: list ?? enginesFor(kind, size), throttle: 0.4, boost: 0, power: 1, colour: null, aim, flame, long: size?.z ?? 1, style: flameStyle(style ?? spec.style), drive: spec.drive, metres: spec.metres, spool: spec.spool, reach: 1, now: null, kick: 0, sought: -Infinity };
      bind(h, bankOf(object));
      live.add(h);
      return h;
    },
    // (`power`: all of it, 0 to 1: a booster that only burns as you boost is out till then)
    // (`reach`: how much longer its flames burn than a ship's own: an afterburner's 1.7)
    set(h, { throttle = h?.throttle, boost = h?.boost, power = h?.power, colour = h?.colour, list = h?.list, reach = h?.reach } = {}) {
      if (!h) return;
      h.reach = Math.max(0.2, Math.min(2, reach));
      h.throttle = Math.max(0, Math.min(1, throttle));
      h.boost = Math.max(0, Math.min(1, boost));
      h.power = Math.max(0, Math.min(1, power));
      h.colour = colour;
      h.list = list;
    },
    remove(h) {
      live.delete(h);
    },
    // the air round them all, 0 (vacuum) … 1 (sea level): a plume as the pressure has it (exhaustSpec.js's plumeIn)
    setAir(k) {
      air = Math.max(0, Math.min(1, Number.isFinite(k) ? k : 0));
    },
    get air() {
      return air;
    },
    get count() {
      return mesh.count;
    },
    // each frame, after everything has moved: `viewport`, the drawing's
    // height in its own pixels (for the three-pixel floor)
    update(t, camera, viewport = 720) {
      // The gas moves at its current heat for this frame. Multiplying the whole
      // scene age by a new heat made a throttle change jump through the flame.
      const flowDt = last === null ? 0 : THREE.MathUtils.clamp(t - mat.uniforms.uTime.value, 0, 0.25);
      mat.uniforms.uTime.value = t;
      mat.uniforms.uHalfH.value = viewport / 2;
      // The batch is drawn round the camera, not the map's middle. A jump leaves
      // the ship hundreds of thousands of units out, where a float32 is a thirtieth
      // of a unit apart, wider than a nozzle: there each flame and glow written in
      // the map's own numbers came off its nozzle and the Falcon's band broke into
      // steps. Near the camera they stay small (the mesh's own place, in doubles,
      // goes to the GPU camera-relative in its modelViewMatrix).
      if (camera) {
        camera.getWorldPosition(eye);
        if (mesh.parent) mesh.parent.worldToLocal(eye);
        mesh.position.copy(eye);
        flames.position.copy(eye);
        for (const m of plumes.meshes) m.position.copy(eye);
      }
      for (const m of plumes.meshes) m.updateWorldMatrix(true, false);
      plumes.begin();
      mesh.updateWorldMatrix(true, false);
      flames.updateWorldMatrix(false, false);
      inv.copy(mesh.matrixWorld).invert();
      // A flame follows its throttle, it doesn't jump to it: it grows as the
      // engines come up and dies back as they're let go. (A frame long after
      // the last, a hitch or a ship just shown, takes it there at once.) Timed
      // on its own clock, not `t`: where the scene's clock stood still, every
      // frame was no time at all, so a flame stepped to its throttle and a
      // boost's kick never showed.
      const at = clock();
      const dt = last === null ? Infinity : at - last;
      last = at;
      const follows = dt > 0 && dt < 0.25;
      let n = 0;
      let nf = 0;
      for (const h of live) {
        const o = h.object;
        const now = (h.now ??= { throttle: h.throttle, boost: h.boost, rate: { throttle: 0, boost: 0 }, flow: 0 });
        if (follows) {
          follow(now, 'throttle', h.throttle, dt, h.spool);
          follow(now, 'boost', h.boost, dt, h.spool);
        } else {
          now.throttle = h.throttle;
          now.boost = h.boost;
          now.rate.throttle = now.rate.boost = 0;
        }
        h.kick = Math.max(0, Math.min(1, now.rate.boost / KICK_AT));
        // (how fast the flame is growing, or dying back: its front churns while it grows, and it lifts off its nozzle as it dies)
        h.surge = Math.max(-1, Math.min(1, (now.rate.throttle + now.rate.boost) / KICK_AT));
        if (!h.bank && at - h.sought > SEEK) {
          h.sought = at;
          bind(h, bankOf(o));
        }
        h.bank?.set(thrust(now.throttle, now.boost) * h.power);
        // (a ship whose kind's plume was solved ahead of time draws that, once its bake is here: plumes.js)
        const baked = plumes.wants(h.kind);
        if (!o.parent || !o.visible || !h.list.length || h.power < 0.01 || (h.bank && !h.flame && !baked)) continue;
        // (anywhere up the tree hidden: none of it)
        let shown = true;
        for (let a = o.parent; a && shown; a = a.parent) shown = a.visible;
        if (!shown) continue;
        o.updateWorldMatrix(true, false);
        // Work entirely in the batch’s space. The ship’s rotation carries
        // the nozzle’s roll as well as its axis. Its width stays constant
        // when a jumping ship is stretched along its length.
        relative.multiplyMatrices(inv, o.matrixWorld);
        const s = sc.setFromMatrixColumn(relative, 0).length();
        turn.setFromRotationMatrix(rotation.extractRotation(relative)).multiply(h.aim);
        const most = FLAME_CAP * h.long * s * h.reach; // (no flame longer than the cap's share of its ship, but for the burn)
        const heat = burnHeat(now.throttle, now.boost) * h.power;
        // (the plume in the air round it: its body's light past the mouth, its width, its diamonds, its length)
        if (h.airAt !== air) {
          h.airAt = air;
          h.plume = plumeIn(h.drive, air);
        }
        const pl = h.plume;
        now.flow += flowDt * (5 + 9 * heat);
        if (baked) {
          // (the gas carries the bake's turbulence down the plume at its own speed: a scroll of the detail's window)
          const level = thrust(now.throttle, now.boost) * h.power;
          h.plumeFlow = ((h.plumeFlow ?? 0) + (flowDt * plumes.speedOf(h.kind, level)) / plumes.windowOf(h.kind)) % 1;
        }
        const lengths = (h.lengths ??= []);
        lengths.length = h.list.length;
        let j = -1;
        for (const e of h.list) {
          j++;
          if (n >= max) break;
          p.fromArray(e.at).applyMatrix4(relative);
          const height = e.heightRatio ?? 1;
          // (the mouth's own disc, never wider than it: the light is inside the nozzle, its brightness the thrust's; till
          // 2026-12-15 it grew to near three radii boosting, a round light over the stern: nozzle.js)
          const half = Math.max(0.004, e.r * MOUTH) * s;
          m4.compose(p, turn, sc.set(h.bank ? 0 : half, half * height, half)); // (a banked ship's glow is its bank's: no disc)
          mesh.setMatrixAt(n, m4);
          // (how hard it burns: a third at idle, all of it at full throttle, more boosting)
          col.set(h.colour ?? e.colour).multiplyScalar(burn(now.throttle, now.boost));
          // (no brighter than the cap, however hard it burns, but for the burn's; and only as much of that as it's lit)
          col.multiplyScalar(Math.min(1, glowCap(now.boost) / Math.max(1e-6, enginePeak([col.r, col.g, col.b]))) * h.power);
          mesh.setColorAt(n, col);
          n++;
          if (baked) {
            // (its plume at its mouth, in its own radii: the bake's box is in nozzle radii)
            const r0 = e.r * s;
            m4.compose(p, turn, sc.set(r0, r0 * height, r0));
            plumes.put(h.kind, m4, { thrust: thrust(now.throttle, now.boost) * h.power, flow: h.plumeFlow, air, colour: h.colour ?? e.colour, seed: j * 1.618 + (h.seed ??= Math.random() * 100) });
            continue;
          }
          if (h.flame && nf < max) {
            // Apply the size cap to the full boost length so a wide nozzle
            // still has room to grow between cruise and boost.
            const style = e.style ? flameStyle(e.style) : h.style;
            // (a jet swells boosting; a band's sections keep their width, or they'd overlap and the sheet stop being one light)
            const r0 = e.r * s;
            const sheet = style.shape[3] < -0.5;
            const r = r0 * (sheet ? 1 : (1 + BURN.wide * now.boost) * Math.min(1.4, Math.sqrt(pl.spread)));
            // (a haze at the exit in its nozzle's own radii, by its drive, the air and the thrust: nozzle.js. Till
            // 2026-12-15 up to 27 radii and three quarters of its ship, a kilometre-long cone behind a Star Destroyer)
            const level = thrust(now.throttle, now.boost) * h.power;
            const radii = h.gas ? (plumeAt(h.gas, air, level)?.length ?? 0) : hazeRadii(h.drive, air, now.throttle, now.boost, h.metres);
            const length = Math.min(r0 * radii * h.reach, most) * (e.share ?? 1);
            lengths[j] = length;
            m4.compose(p, turn, sc.set(r, r * height, length));
            // (a section of a band: its root along the stern, not square to the ship)
            if (e.slope) for (let k = 0; k < 3; k++) m4.elements[k] += ((e.slope * r) / Math.max(length, 1e-9)) * m4.elements[8 + k];
            flames.setMatrixAt(nf, m4);
            // (the body past the mouth as bright as the air lets it be: the glow at the mouth is the glow's)
            if (h.gas) {
              // its gas's colour at this thrust, as bright as the nozzle burns (the glow's peak, kept under the cap)
              const [br, bg, bb] = blackbody(temperatureAt(h.gas, level));
              // (never over the film's white however hard it burns: summed down its length, a brighter body clipped to a
              // round white ball over the nozzle at boost, the owner's RTX 5090; a light that clips to a blob larger
              // than its source is a fault, the owner’s graphics standard)
              fcol.setRGB(br, bg, bb).multiplyScalar(Math.min(FLAME_PEAK, enginePeak([col.r, col.g, col.b])) * pl.visible);
              flames.setColorAt(nf, fcol);
            } else flames.setColorAt(nf, fcol.copy(col).multiplyScalar(pl.visible));
            const [ragged, tight, diamonds, twist] = style.shape;
            styles.setXYZW(nf, ragged * pl.ragged, sheet ? tight : tight / pl.spread, diamonds * pl.diamonds, twist);
            burns.setXYZW(nf, heat, now.boost, h.surge, now.flow);
            nf++;
          }
        }
      }
      plumes.end(t);
      flames.count = nf;
      flames.instanceMatrix.needsUpdate = true;
      styles.needsUpdate = true;
      burns.needsUpdate = true;
      if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
      flames.visible = nf > 0;
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.visible = n > 0;
    },
    dispose() {
      mesh.removeFromParent();
      geo.dispose();
      mat.dispose();
      mesh.dispose();
      flames.removeFromParent();
      flameGeo.dispose();
      flameMat.dispose();
      flames.dispose();
      plumes.dispose();
      live.clear();
    },
  };
}
