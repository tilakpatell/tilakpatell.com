// Every ship's engines alight with its throttle: the hero ship's, the
// traffic's and the hunters', as one draw. Each engine is a small glow
// across the mouth of its nozzle, its colour the ship's own, a
// paler core, flickering a little, and never smaller on the screen than
// three pixels (so a fighter far off still glints as it turns away).
//
// And behind each, its exhaust: a flame out of the nozzle along the ship's
// own stern, a body of light looked through and not a skin (flameFrag): a
// soft sheath in its colour, no wider than the nozzle, cooling as it's drawn
// out to a point and shivering, a white-hot heart a third as wide, and the
// diamonds a hard jet stands in itself; a few nozzles long idling and most of
// a ship's length at full throttle, longer boosting (flameLength). Every
// flame on the map is one more draw, the ship you fly's and its boosters'
// among them (`flame: false` for none; a handle's `power` for a booster that
// only burns as you boost).
//
// The engines sit under the ship (ENGINE_CAP): no glow brighter at its
// hottest than 0.8, below a lit hull's 1 and the bloom's threshold, so the
// ship is the brightest thing in its own picture and not its exhaust; and
// the hero's plumes (trail.js, capped by capPlume) never longer than 0.6 of
// the ship. The boost adds size and length, never brightness. One thing is
// over it: the flame's heart (FLAME_HEART), a third of a nozzle wide.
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
// flameLength(throttle, boost) → an uncapped flame's length in nozzle radii
// FLAME_HEART: how hot a flame's heart is
// createEngines({ parent, max, steps, clock }) → { add(kind, object, { size, list, aft, flame }) →
//   handle, set(handle, { throttle, boost, power, colour, list }), remove(handle), update(t,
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
import { FALCON_ENGINES, XWING_ENGINES } from './hulls';
import { ENGINES as PLUMES } from './shipModels';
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

// the glow's core, as a share of its colour's brightest channel (FRAG below)
const CORE = 0.6;
export const enginePeak = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b + CORE * Math.max(r, g, b);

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
// the two ends leave a wake (`wake`: shipExhaust.js).
const FALCON_RIM = Math.hypot(FALCON_ENGINES[0][0], FALCON_ENGINES[0][2]);
const BAND = 13;
const BAND_ARC = 1.16; // radians of the stern it covers (hulls.js’s engineArc, short of its ends)
// (how far apart two sheets sit, in nozzle radii: each is 0.95 wide to where it has half gone, and they cross just inside that)
export const SHEET_PITCH = 2 * 0.9 * 0.95;
function falconBand(place, high) {
  const half = Math.sin(BAND_ARC / 2) * FALCON_RIM;
  const r = (2 * half) / (BAND - 1) / SHEET_PITCH;
  return Array.from({ length: BAND }, (_, i) => {
    const a = Math.asin((-half + (2 * half * i) / (BAND - 1)) / FALCON_RIM);
    const [fore, aft] = [place(a - 1e-3), place(a + 1e-3)];
    return { at: place(a), r, colour: '#8fd0ff', box: false, heightRatio: high / r, slope: (aft[2] - fore[2]) / (aft[0] - fore[0]), wake: i === 0 || i === BAND - 1 || i === (BAND - 1) / 2 };
  });
}

export const HERO_ENGINES = {
  // The Falcon’s broad, shallow sublight band (hulls.js), as the sections of
  // one light round the curve of its stern (falconBand).
  falcon: falconBand((a) => [Math.sin(a) * FALCON_RIM, 0, Math.cos(a) * FALCON_RIM], 0.005),
  xwing: at(XWING_ENGINES, 0.012, '#ffb0c8'),
  rv: at(PLUMES.rv, 0.0095, '#ffb060'),
  cruiser: at([[0, 0, 0.162]], 0.03, '#7dff9a'),
};

// The flight models are centred, scaled and turned at mount (shipModelsCore).
// These mouths are measured in the fitted pivot. The GLBs have no nozzle sockets.
export const MOUNTED_ENGINES = {
  xwing: at([-1, 1].flatMap((sy) => [-1, 1].map((sx) => [sx * 0.04359, sy * 0.02523, 0.18])), 0.0085, '#ffb0c8'),
  // (the model's stern is flatter than the built hull's circle: its middle at 0.132, 0.123 where the old three sections' outer two sat)
  falcon: falconBand((a) => [Math.sin(a) * FALCON_RIM, -0.0031, 0.132 - 0.009 * ((1 - Math.cos(a)) / (1 - Math.cos(0.42)))], 0.0052),
};

export const ENGINES = {
  // by hand where its engines aren't one in the middle of its stern, or its
  // glow isn't the guess's
  xwing: at([[-0.13, 0.12, -0.45], [0.13, 0.12, -0.45], [-0.13, -0.12, -0.45], [0.13, -0.12, -0.45]], 0.1, '#ffb0c8', true),
  tie: at([[0, 0, -0.3]], 0.25, '#ff8a6a', true),
  interceptor: at([[0, 0, -0.3]], 0.22, '#ff8a6a', true),
  tiebomber: at([[-0.22, 0, -0.45], [0.22, 0, -0.45]], 0.18, '#ff8a6a', true),
  awing: at([[-0.3, 0, -0.5], [0.3, 0, -0.5]], 0.16, '#9fd8ff', true),
  ywing: at([[-0.35, 0, -0.5], [0.35, 0, -0.5]], 0.14, '#ff9a6a', true),
  slave1: at([[-0.2, -0.3, -0.5], [0.2, -0.3, -0.5]], 0.14, '#ffb36a', true),
  corvette: at([[-0.25, 0, -0.5], [0.25, 0, -0.5], [0, 0.3, -0.5], [0, -0.3, -0.5]], 0.12, '#ff7f6a', true),
  // (the model's three great bells, low on its stern: a quarter of its height under its middle)
  destroyer: at([[-0.2, -0.25, -0.5], [0.2, -0.25, -0.5], [0, -0.25, -0.5]], 0.1, '#9fd8ff', true),
  // (Rick's saucer, glbFleet.js: its two cans, rickmorty/cruiser3dCore.js's CANS)
  councilship: at([[-0.322, 0.09, -0.48], [0.322, 0.09, -0.48]], 0.1, '#7dff9a', true),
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

export function glowSize(throttle, boost, min = 0.004, r = 1) {
  return Math.max(min, r * (0.6 + 0.9 * throttle + 1.2 * boost));
}

// a flame's length in its nozzle's radii: a pilot light idling, a jet at
// full throttle, an afterburner boosting
export const flameLength = (throttle, boost) => 3 + 10 * Math.max(0, Math.min(1, throttle)) + 14 * Math.max(0, Math.min(1, boost));
const MAX_FLAME = flameLength(1, 1);
// the longest a flame is, as a share of its ship: most of a ship's length
// boosting (the wake behind it, trail.js, runs on to ENGINE_CAP.length)
export const FLAME_CAP = 0.85;

// The flame's heart, alone, is hotter than the cap: a third of a nozzle wide,
// over the bloom's threshold, so a jet has a white-hot middle and glows as one
// (the owner's later word: an exhaust has to look like an exhaust). Its
// sheath, and the wide glow round the nozzle, stay under ENGINE_CAP.
export const FLAME_HEART = 2.6;

// What kind of fire it is: [how ragged its edge and how much it boils, how
// tightly it holds its width (under 1 it spreads as it goes), how hard its
// shock diamonds stand, how much it corkscrews], and how long it is beside a
// jet. A jet is the engines every ship came with; the rest are what's
// strapped on in the hangar (modules.js) or a crew's own drive.
//   jet     a hard, clean burn with diamonds in it
//   slot    the Falcon's broad band: not jets but one sheet of light off the
//           whole of it, its sections' flames as wide all the way down so they
//           run together, streaked along its length, thinning to nothing (its
//           corkscrew is −1: the shader's word for a sheet)
//   rocket  a solid booster: wide, boiling, ragged, spreading as it goes
//   ion     a thin, steady needle, half as long again
//   pulse   a repulsor's push: a short, soft tongue off the back of its disc
//   plasma  portal fluid: a green corkscrew that never sits still
export const FLAME_STYLES = {
  jet: { shape: [0.34, 1, 1, 0], long: 1 },
  slot: { shape: [0.1, 1, 0, -1], long: 0.8 },
  rocket: { shape: [0.95, 0.62, 0.3, 0], long: 1.15 },
  ion: { shape: [0.07, 1.7, 0, 0], long: 1.5 },
  pulse: { shape: [0.22, 1.2, 0, 0], long: 0.5 },
  plasma: { shape: [0.6, 0.9, 0, 1], long: 1.1 },
};
export const flameStyle = (name) => FLAME_STYLES[name] ?? FLAME_STYLES.jet;
// (a kind's own fire, where it isn't a jet's)
const KIND_STYLE = { falcon: 'slot', cruiser: 'plasma', councilship: 'plasma', saucer: 'plasma', federation: 'plasma', rv: 'rocket' };
// How a flame follows the throttle: it swells up to it and sinks back, never
// steps. `up` and `down` are how long it takes, in seconds (it lights quicker
// than it dies); it starts from rest and arrives at rest (follow, below), so
// a key pressed is a flame growing, not one a third longer the next frame. A
// boost lighting runs a little long while it's growing fastest (KICK).
const FOLLOW = { up: 0.34, down: 0.6 };
const KICK = 0.12;
const KICK_AT = 2 / (Math.E * FOLLOW.up); // (how fast a boost grows at its fastest, a share a second)
// (a critically damped spring to `target`, good at any frame time: Game Programming Gems 4's smooth damp)
function follow(now, key, target, dt) {
  const w = 2 / (target > now[key] ? FOLLOW.up : FOLLOW.down);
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
  // each flame's kind of fire (FLAME_STYLES' shape) and how hard it burns: [heat, boost, surge]
  geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aBurn', new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
  return geo;
}

const FLAME_VERT = /* glsl */ `
attribute vec4 aStyle;
attribute vec3 aBurn;
varying vec3 vColour;
varying vec3 vAt;
varying vec3 vEye;
varying vec4 vStyle;
varying vec3 vBurn;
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
varying vec3 vBurn; // how hard it burns, how much of that is the boost, and how fast it's growing (-1 dying back to 1)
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
  float sheet = step(vStyle.w, -0.5);
  // the gas, carried down the jet: big slow lumps, and a finer churn warped by them
  float flow = uTime * (5.0 + 9.0 * heat);
  vec3 q = vec3(p.x * 0.9, p.y * 0.9 * vHeight, s * 0.32 - flow * 0.32) + vSeed;
  float coarse = lumps(q);
  ${steps > 8 ? 'float fine = lumps(vec3(p.x * 2.1, p.y * 2.1 * vHeight, s * 0.75 - flow * 0.75) + coarse * 1.6 + 11.0 + vSeed);' : 'float fine = coarse;'}
  float mixing = smoothstep(0.0, 0.4, z); // (smooth out of the nozzle, rougher as it mixes)
  // a flame growing pushes a churning front ahead of it, wider and rougher;
  // one dying back lifts off its nozzle, its core going first
  float grow = max(vBurn.z, 0.0);
  float die = max(-vBurn.z, 0.0);
  if (sheet > 0.5) {
    // a sheet keeps its width down its whole length (so the sections of one
    // band meet and are one light) and only thins; streaks run along it
    float swellS = mix(1.0, 0.82 + 0.2 * sin(min(1.0, z * 3.2) * 3.14159), smoothstep(0.0, 0.1, z));
    float across = abs(p.x) / 0.95;
    float thick = abs(p.y) / max(swellS * pow(1.0 - z, 0.4), 1e-3);
    float streaks = lumps(vec3((p.x + vBand) * 2.6, 0.0, s * 0.16 - flow * 0.1));
    float dS = pow(pow(across, 4.0) + pow(thick, 4.0), 0.25);
    float insideS = smoothstep(1.06, 0.74, dS);
    float sheathS = 0.55 * insideS * pow(1.0 - z, 1.5) * (0.5 + 0.9 * streaks);
    float heartS = exp(-thick * thick * 5.0) * smoothstep(1.02, 0.8, across) * pow(max(0.0, 1.0 - z * 1.7), 1.8) * (0.7 + 0.5 * streaks);
    return vec3(sheathS, heartS, sheathS * (1.0 - z) * (1.0 - z));
  }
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
  float inside = smoothstep(1.05, 0.62, d);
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
  float heart = smoothstep(rc + 0.22, max(rc - 0.12, 0.0), r) * step(s, coreLen) * (0.8 + 0.3 * fine);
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
  heart += node * fade * smoothstep(discR + 0.2, max(discR - 0.15, 0.0), r) * vStyle.z * smoothstep(0.35, 0.75, heat) * (1.6 + 1.4 * vBurn.y);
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
  float body = 1.0 - exp(-lit.x * 2.1);
  float hot = 1.0 - exp(-lit.y * 2.4);
  float level = max(vColour.r, max(vColour.g, vColour.b));
  vec3 tint = vColour / max(level, 1e-4);
  // fire cools as it goes: its own colour fresh out of the nozzle, deeper
  // (its colour squared: the pale gone out of it) and dimmer down its tail
  float fresh = clamp(lit.z / max(lit.x, 1e-4) * 1.7, 0.0, 1.0);
  vec3 cool = tint * tint * 0.62;
  vec3 flameColour = level * mix(cool, mix(tint, vec3(1.0), 0.18) * 1.35, fresh);
  // the heart goes with how hard it burns (none to speak of idling), and a
  // little of the fire's colour stays in it at its rim
  vec3 heart = mix(tint, vec3(1.0), 0.25 + 0.4 * hot * hot) * hot * ${FLAME_HEART.toFixed(2)} * smoothstep(0.08, 0.6, level) * (1.0 + 0.15 * vBurn.y);
  // a burning thing never holds quite still: a shimmer of its own, quicker the harder it burns
  float flick = 1.0 + (0.035 + 0.03 * vBurn.x) * sin(uTime * (27.0 + 9.0 * vBurn.x) + vSeed * 3.1) * sin(uTime * 13.7 + vSeed);
  gl_FragColor = vec4((flameColour * body + heart) * flick * vVisibility, 1.0);
}`;

// (three declares instanceMatrix and instanceColor for an instanced mesh's shader)
const VERT = /* glsl */ `
uniform float uTime;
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
  // a flicker of its own (gl_InstanceID: no attribute for it)
  float id = float(gl_InstanceID);
  vFlick = 0.88 + 0.12 * sin(uTime * 23.0 + id * 7.31) * sin(uTime * 9.7 + id * 3.17);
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
  // (tight to the nozzle: a wide soft disc over the engines was a blur on the stern)
  float glow = pow(1.0 - d, 4.5) * 0.75;
  float core = exp(-d * 18.0) * ${CORE.toFixed(2)} * level;
  gl_FragColor = vec4((vColour * glow + vec3(core)) * vFlick, 1.0);
}`;

const AFT = [0, 0, -1]; // (a model's nose is +z: glbFleet.js)
const AHEAD = new THREE.Vector3(0, 0, 1); // the flame's own axis

// (`steps`: how many samples the look through a flame takes; fewer on a phone)
// (the flames' own clock, in seconds: a scene's `t` stands still under less
// motion and at the quality floor, while the ship still flies and its throttle moves)
const wallClock = () => performance.now() / 1000;

export function createEngines({ parent, max = 256, steps = 12, clock = wallClock } = {}) {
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
  const live = new Set();
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const inv = new THREE.Matrix4();
  const relative = new THREE.Matrix4();
  const rotation = new THREE.Matrix4();
  const turn = new THREE.Quaternion();
  const eye = new THREE.Vector3(); // (the camera, in the parent's space: where the batch is drawn from)
  return {
    mesh,
    flames,
    add(kind, object, { list = null, size = null, aft = AFT, flame = true, style = null } = {}) {
      // (`long`: the ship's own length in its units, for the cap on its flames)
      const aim = new THREE.Quaternion().setFromUnitVectors(AHEAD, new THREE.Vector3(...aft).normalize());
      const h = { kind, object, list: list ?? enginesFor(kind, size), throttle: 0.4, boost: 0, power: 1, colour: null, aim, flame, long: size?.z ?? 1, style: flameStyle(style ?? KIND_STYLE[kind]), reach: 1, now: null, kick: 0 };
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
    get count() {
      return mesh.count;
    },
    // each frame, after everything has moved: `viewport`, the drawing's
    // height in its own pixels (for the three-pixel floor)
    update(t, camera, viewport = 720) {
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
      }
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
        const now = (h.now ??= { throttle: h.throttle, boost: h.boost, rate: { throttle: 0, boost: 0 } });
        if (follows) {
          follow(now, 'throttle', h.throttle, dt);
          follow(now, 'boost', h.boost, dt);
        } else {
          now.throttle = h.throttle;
          now.boost = h.boost;
          now.rate.throttle = now.rate.boost = 0;
        }
        h.kick = Math.max(0, Math.min(1, now.rate.boost / KICK_AT));
        // (how fast the flame is growing, or dying back: its front churns while it grows, and it lifts off its nozzle as it dies)
        h.surge = Math.max(-1, Math.min(1, (now.rate.throttle + now.rate.boost) / KICK_AT));
        if (!o.parent || !o.visible || !h.list.length || h.power < 0.01) continue;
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
        const stretch = (flameLength(now.throttle, now.boost) / MAX_FLAME) * (1 + KICK * h.kick);
        const most = FLAME_CAP * h.long * s * h.reach; // (no flame longer than the cap's share of its ship)
        const heat = burn(now.throttle, now.boost) / 1.5;
        for (const e of h.list) {
          if (n >= max) break;
          p.fromArray(e.at).applyMatrix4(relative);
          const height = e.heightRatio ?? 1;
          const half = glowSize(now.throttle, now.boost, 0.004, e.r) * s;
          m4.compose(p, turn, sc.set(half, half * height, half));
          mesh.setMatrixAt(n, m4);
          // (how hard it burns: a third at idle, all of it at full throttle, more boosting)
          col.set(h.colour ?? e.colour).multiplyScalar(burn(now.throttle, now.boost));
          // (no brighter than the cap, however hard it burns; and only as much of that as it's lit)
          col.multiplyScalar(Math.min(1, ENGINE_CAP.luminance / Math.max(1e-6, enginePeak([col.r, col.g, col.b]))) * h.power);
          mesh.setColorAt(n, col);
          n++;
          if (h.flame && nf < max) {
            const r = e.r * s;
            // Apply the size cap to the full boost length so a wide nozzle
            // still has room to grow between cruise and boost.
            const style = e.style ? flameStyle(e.style) : h.style;
            const length = Math.min(r * MAX_FLAME * h.reach, most) * stretch * style.long;
            m4.compose(p, turn, sc.set(r, r * height, length));
            // (a section of a band: its root along the stern, not square to the ship)
            if (e.slope) for (let k = 0; k < 3; k++) m4.elements[k] += ((e.slope * r) / Math.max(length, 1e-9)) * m4.elements[8 + k];
            flames.setMatrixAt(nf, m4);
            flames.setColorAt(nf, col);
            styles.setXYZW(nf, ...style.shape);
            burns.setXYZ(nf, heat * h.power, now.boost, h.surge);
            nf++;
          }
        }
      }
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
      live.clear();
    },
  };
}
