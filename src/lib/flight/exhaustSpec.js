// What every ship's exhaust is, by the kind of drive that makes it and how
// the ship shows it on screen: the one spec every flame and glow on the maps
// reads (universe/engines.js draws them, shipExhaust.js puts the hero's on its hull,
// spaceLight.js lights the hull with it). No ship has a flame of its own
// beside this. Pure, tested. The table, with what each ship shows on screen
// and what physics says of its drive: docs/research/2026-12-15-exhaust.md.
//
// The physics it keeps:
//   - Emission is light, by temperature: the hottest gas is the jet's middle,
//     near white, shading to the drive's colour at the rim (the shader's
//     heart, and the instance colour here, the rim's). A drive's colour is
//     the one each ship shows on screen.
//   - A plume follows the pressure round it. A chemical rocket's in air is a
//     tight column with shock diamonds standing in it (the exhaust over- or
//     under-expanded against the air, the Mach discs); in vacuum it spreads
//     wide and goes nearly invisible a little past the nozzle (no air to
//     hold it in, nothing for it to mix with and burn in: no diamonds, no
//     billowing). A plasma or ion drive's jet is faint in vacuum but for its
//     mouth.
//   - It follows the throttle: idle a dim glow in the ports, thrust a
//     brighter, longer core, the boost the long bright jet; a drive takes
//     real time to spool up and down (SPOOL), longer the bigger the ship.
//   - Its flicker is turbulence: noise over time at frequencies that never
//     line up (flicker), never a loop.
//
// DRIVES[drive]: { name, style (engines.js's FLAME_STYLES), spool: { up, down } (s),
//   vacuum, air: { visible, spread, diamonds, ragged, length } (plumeIn's ends),
//   turbulence (the flicker's depth), light (how much of the flame's heat lights its hull) }
// SHIPS[kind]: { drive, rim (the colour on screen), metres (its true length), screen (what it shows) }
// spoolShare(metres) → how many times a fighter's spool a ship this long takes
// exhaustOf(kind) → { kind, drive, rim, screen, spool: { up, down }, style, ... }: a kind
//   not listed is a sublight drive in the guessed engines' colour
// plumeIn(drive, air) → the plume at an air pressure (0 vacuum … 1 sea level): its
//   body's brightness past the mouth, its width, diamonds, raggedness and length, each × the drive's own
// linearOf(rim) → the rim's [r, g, b] as linear light
// coreOf(rim, heat) → the hottest gas's colour: the rim's taken toward white by how hot it burns
// flicker(t, seed, depth) → 1 ± depth: the turbulence's flicker at time t (non-periodic)
// FLICKER_GLSL: flicker's noise for a shader, exhaustFlicker(t, seed) → −1 … 1
// lightOf(rim, heat, drive) → { colour, strength }: the flame as a light on its hull and what's near

export const DRIVES = Object.freeze({
  // Star Wars sublight: an ion drive's hot plasma. The film's engines glow
  // hard in their ports with only a short haze behind; nothing billows.
  ion: drive('Sublight ion drive', 'jet', { up: 0.45, down: 0.8 }, plume(0.38, 1.08, 0, 0.45, 0.72), plume(1, 1, 0.3, 1, 1), 0.05, 1),
  // the Falcon's one long grille: the same drive, its light a sheet off the whole stern
  slot: drive('Sublight ion drive, a single grille', 'slot', { up: 0.5, down: 0.9 }, plume(0.42, 1, 0, 0.5, 0.8), plume(1, 1, 0.3, 1, 1), 0.04, 1),
  // a chemical rocket: in air a tight column with diamonds, in vacuum wide and nearly invisible
  rocket: drive('Chemical rocket', 'rocket', { up: 0.2, down: 0.3 }, plume(0.22, 1.9, 0, 0.35, 0.55), plume(1, 0.82, 1, 1, 1), 0.16, 0.9),
  // a plasma drive (portal fluid, Rick's): a hot plasma jet, its colour its fuel's
  plasma: drive('Plasma drive', 'plasma', { up: 0.4, down: 0.7 }, plume(0.48, 1.12, 0, 0.55, 0.75), plume(1, 1, 0.6, 1, 1), 0.09, 1),
  // Rick's cruiser's two cans: the plasma drive, coiling as the show draws it
  cruiser: drive('Plasma drive, two cans', 'cruiser', { up: 0.4, down: 0.7 }, plume(0.5, 1.1, 0, 0.6, 0.78), plume(1, 1, 0.65, 1, 1), 0.08, 1),
});

// How long a drive takes to spool by the size of the ship it drives. The
// times in DRIVES are a fighter's (FIGHTER metres long, an X-wing). A
// bigger ship carries the same kind of drive built bigger: its bells, its
// feed and its reactor grow with its length, and the gas takes as much
// longer to fill them, so the time grows with the drive's size, the cube
// root of the ship's mass, which goes as its length cubed: by the length
// itself would leave a Star Destroyer a minute lighting its engines, and
// the films show it seconds. (A smaller ship than a fighter is no quicker:
// its drive is a fighter's, smaller.)
export const FIGHTER = 12.5;
export const spoolShare = (metres) => Math.cbrt(Math.max(1, (Number.isFinite(metres) ? metres : FIGHTER) / FIGHTER));

// What each ship shows on screen, and its drive. The hero ships first (the
// ones a visitor flies), then the traffic and the hunters by their kind.
export const SHIPS = Object.freeze({
  // (its colour by temperature, the owner, 2026-12-15, “no pink … colour from temperature”: a blackbody at 3,200 K, engineKinds.js's blackbody, as it reads on screen)
  xwing: ship('ion', '#ffbf7a', 12.5, 'Four engine nozzles glowing a hot orange round a near-white middle, no flame (A New Hope, the trench run)'),
  falcon: ship('slot', '#8fd0ff', 34.75, 'The curved sublight grille across the stern, one band of pale blue-white light; no plume beyond a glow off it (A New Hope, The Empire Strikes Back)'),
  cruiser: ship('cruiser', '#50dfff', 4.5, 'Two thruster cans either side of the saucer, cyan-white jets out of them (Rick and Morty, the space cruiser)'),
  rv: ship('rocket', '#ffb060', 9, 'The home-made rockets under its wings: orange chemical flame with shock diamonds near the ground, faint and wide in space (the site’s own RV)'),
  tie: ship('ion', '#ff8a6a', 7.24, 'Twin ion engines behind the cockpit: a dim red-orange glow at the back, no visible plume (A New Hope)'),
  interceptor: ship('ion', '#ff8a6a', 9.6, 'As the TIE’s: a dim red-orange glow at the back (Return of the Jedi)'),
  tieadvanced: ship('ion', '#ff8a6a', 9.2, 'Vader’s TIE Advanced: the twin ion engines’ dim red-orange glow at the back (A New Hope)'),
  tiestriker: ship('ion', '#ff8a6a', 15.2, 'The TIE striker’s ion engines: a dim red-orange glow (Rogue One)'),
  tiedefender: ship('ion', '#ff8a6a', 9.2, 'The TIE defender’s three pods: a dim red-orange glow (Rebels)'),
  tiebomber: ship('ion', '#ff8a6a', 7.8, 'Two pods’ ion engines: a dim red-orange glow (The Empire Strikes Back)'),
  awing: ship('ion', '#9fd8ff', 9.6, 'Two big engine pods glowing blue-white (Return of the Jedi, Rebels)'),
  ywing: ship('ion', '#ff9a6a', 23.4, 'Two nacelles’ ends glowing red-orange (A New Hope)'),
  slave1: ship('ion', '#ffb36a', 21.5, 'The stern’s engines glowing orange (The Empire Strikes Back)'),
  corvette: ship('ion', '#ff7f6a', 150, 'A bank of eleven engines glowing red-orange across the stern (A New Hope, Rogue One)'),
  destroyer: ship('ion', '#9fd8ff', 1600, 'Great engine bells glowing blue-white (A New Hope)'),
  venator: ship('ion', '#aae1ff', 1137, 'Four great bells and six small between and beside them, glowing blue-white (Revenge of the Sith, The Clone Wars)'),
  moncal: ship('ion', '#aae1ff', 1200, 'Nine bells in the stern’s pods, glowing blue-white, as the site’s kit has drawn them'),
  councilship: ship('cruiser', '#50dfff', 40, 'The Council’s saucer: the cruiser’s two cans, cyan-white (Rick and Morty)'),
  saucer: ship('plasma', '#7dff9a', 12, 'A ring of green-white jets round the back of the saucer (Rick and Morty)'),
  federation: ship('plasma', '#7dff9a', 60, 'Green-white jets round the back (Rick and Morty, the Galactic Federation)'),
});

// (a guessed engine's colour, engines.js's GUESS: the side's own light)
const GUESSED = Object.freeze({ drive: 'ion', rim: '#ffc080', metres: FIGHTER, screen: 'No engines of its own on screen: one guessed in the middle of its stern, a sublight drive’s' });

function drive(name, style, spool, vacuum, air, turbulence, light) {
  return Object.freeze({ name, style, spool: Object.freeze(spool), vacuum, air, turbulence, light });
}
function plume(visible, spread, diamonds, ragged, length) {
  return Object.freeze({ visible, spread, diamonds, ragged, length });
}
function ship(driveName, rim, metres, screen) {
  return Object.freeze({ drive: driveName, rim, metres, screen });
}


export function exhaustOf(kind) {
  const s = (typeof kind === 'string' && Object.hasOwn(SHIPS, kind) ? SHIPS[kind] : null) ?? GUESSED;
  const d = DRIVES[s.drive];
  const k = spoolShare(s.metres);
  return { kind, drive: s.drive, rim: s.rim, metres: s.metres, screen: s.screen, style: d.style, spool: { up: d.spool.up * k, down: d.spool.down * k }, turbulence: d.turbulence, light: d.light };
}

const clamp01 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
const mix = (a, b, k) => a + (b - a) * k;

// A plume in the air round it, 0 (vacuum) to 1 (sea level). Pressure acts
// on a plume as its square root does on the jet's boundary (the plume's
// edge sits where the gas's pressure falls to the ambient's), so the first
// thin air already pulls a vacuum plume in: k = √air.
export function plumeIn(driveName, air = 0) {
  const d = DRIVES[driveName] ?? DRIVES.ion;
  const k = Math.sqrt(clamp01(air));
  const out = {};
  for (const key of ['visible', 'spread', 'diamonds', 'ragged', 'length']) out[key] = mix(d.vacuum[key], d.air[key], k);
  return out;
}

// the hottest gas: the rim's colour taken toward white by how hot it burns
// (heat 0 idle … 1 full throttle … more boosting), [r, g, b] 0…1
export function coreOf(rim, heat = 1) {
  const [r, g, b] = rgbOf(rim);
  const w = Math.min(0.92, 0.35 + 0.45 * Math.max(0, heat));
  return [mix(r, 1, w), mix(g, 1, w), mix(b, 1, w)];
}

// a colour as light: the sRGB channel taken to linear (a vertex colour or a
// material's is linear; the rim is written as it reads on screen)
export function linearOf(hex) {
  return rgbOf(hex).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
}

export function rgbOf(hex) {
  const n = typeof hex === 'string' && /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : 0xffffff;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// The flame as a light: its colour between the core's and the rim's (the
// gas a hull sees is mostly the hot middle), its strength by the heat and
// the drive's share of it that lights (a rocket's soot holds some back).
export function lightOf(rim, heat, driveName = 'ion') {
  const core = coreOf(rim, heat);
  const [r, g, b] = rgbOf(rim);
  const d = DRIVES[driveName] ?? DRIVES.ion;
  return { colour: [mix(r, core[0], 0.6), mix(g, core[1], 0.6), mix(b, core[2], 0.6)], strength: Math.max(0, heat) * d.light };
}

// Turbulence: value noise over time, three octaves at frequencies whose
// ratios are irrational (no common period: the flicker never repeats), one
// seed an engine so no two flicker together. 1 ± depth, never past it.
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
const noise1 = (x) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return mix(hash(i), hash(i + 1), u) * 2 - 1;
};
const OCTAVES = [
  [7.3, 0.55],
  [7.3 * Math.SQRT2, 0.3],
  [7.3 * Math.PI, 0.15],
];
export function flicker(t, seed = 0, depth = 0.05) {
  let v = 0;
  for (const [f, a] of OCTAVES) v += a * noise1(t * f + seed * 17.13);
  return 1 + depth * Math.max(-1, Math.min(1, v));
}

// The same turbulence for a shader: exhaustFlicker(t, seed) is flicker's
// noise, −1 … 1, before its depth (one source for both: the octaves above).
export const FLICKER_GLSL = /* glsl */ `
float exhaustHash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453123); }
float exhaustNoise(float x) {
  float i = floor(x);
  float f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(exhaustHash(i), exhaustHash(i + 1.0), u) * 2.0 - 1.0;
}
float exhaustFlicker(float t, float seed) {
  float s = seed * 17.13;
  float v = ${OCTAVES.map(([f, a]) => `${a.toFixed(2)} * exhaustNoise(t * ${f.toFixed(4)} + s)`).join(' + ')};
  return clamp(v, -1.0, 1.0);
}
`;
