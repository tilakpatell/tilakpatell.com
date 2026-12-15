// Far places as stars, the galaxy's way. In the Star Wars galaxy the other
// systems are only stars in the sky; here, every world, moon and wonder past
// where it's real (realAt: twenty of its reaches, never under 1,500) is a
// star on the sky along its true direction, at skyFar (deepspace.js's
// SKY_FAR, where the background galaxies ride): Astra's point, as every star
// on this sky is (lib/three/starLook.js's profile), in its own colour (its
// swatch, a quarter of the way to white), steady: no glare, no spikes, no
// waver (lib/space/starSky.js's SHIMMER is 0; the sums stay, should a sky
// with air want them). That it is a place is the interface's to say.
// Nearer is brighter and bigger
// (brightness: 7 to 20 px sprites), and the one you're aimed at or going to
// (`focus`) steadily brighter, sky/twinkle.js twinkling over it as the
// galaxy's picked beacon does. Its real mesh is hidden
// out there (its lights ride in its group); over the last fifth before it's
// real the star fades and the real thing takes over. A world (a planet or a
// moon, given its body) is held real out to WORLD_HOLD of that, and past it
// is the ball it is: its true size, its own colours (planetTone.js), lit from
// its own star and its night side by the sky as up close (lib/three/nightSide.js;
// a far disc too, not a rock), until it's as small as its star and becomes it, in the same
// draw. Before, a world 93 pixels across went to a 20-pixel star in a frame.
//
// Only the camera's own sector shows (`sector`, layout.js's mapSectorOf):
// from the main map the Rick and Morty sector's worlds are nothing at all,
// and the other way round. The home system's stations are no stars of their
// own: near the sun (within STATION_REAL of the camera) they're real, past that
// they're nothing, the home sun being the home system's star.
//
// The rules (realAt, starK, brightness, starPx, FAR_STARS) are pure and
// tested; createFarStars draws them: one Points for all of them, one draw
// call, no textures, on every tier. The Expanse (expanse/scene) draws its
// systems with it too, with no sector given (nothing filtered).
//
// createFarStars(parent, { places: [{ id, at, reach | r, color, sector?, station?, group?, tones?, light? }], skyFar, slots = 0, slotSize = 400, discs = 0, far = 45000 })
//   (a world's body: `r` its radius, `tones` its own colours (planetTone.js's tonesOf: { a, b,
//   share }, linear), `light` the way to its star from it, in the map's axes (lighting.js's
//   sunFor, read each frame); with r and tones it's held real out to WORLD_HOLD and is a
//   ball past it, its two colours mottled)
//   → { points, update(camera, dt, { focus, sector, live }), kOf(id) → 0 (real) … 1 (far), dispose(),
//       setSlot, showSlots, hideSlots, fadeSlot, discs, pops }
// `at` is in the parent's space (the map's), and the points are added to it.
//
// The endless space's far layer rides in the same draw (expanse/scene):
// - `slots` sectors' specks, `slotSize` each: setSlot(i, { centre, at, color, r, count }); setSpeck(i, j, on)
//   puts the j-th speck of slot i out or back (a gone star: expanse.js), till the slot is set again
//   uploads one sector's stars (at: Float32Array xyz from its centre, color: Uint8Array
//   rgb, r: Float32Array radii) into its range alone, hidden; showSlots(list) and
//   hideSlots(list) flip slots in one call, so a swap lands in one frame, and
//   fadeSlot(i, seconds) eases one in instead. Each slot's centre is taken from the
//   camera in doubles every update and handed to the chip as uSlot[i], so its specks
//   are where they are however far out (a speck's own numbers are within a sector).
//   A speck is drawn past the far plane only (expanse/scene/levels.js): nearer, it's a disc.
// - `discs` bodies drawn as discs of their true size within the far plane:
//   discs.begin(), push(x, y, z, r, cr, cg, cb, lx, ly, lz, alpha, key?, rough?, weather?) in the map's
//   space (l: the way to its light, or nought for a star's own light; rough, 0 … 1: a rock's
//   own lumps, from its seed, or 0 for a smooth ball; under nought, a giant's cloud bands
//   across its turning, their seed the number's size). A generated giant instead
//   has weather { seed, longitude, y, r, bands } from Astra's orbital profile. end(); sorted
//   far to near, the nearest kept past capacity, written from the camera as last updated
//   (so after update() in the frame). Nothing is made a frame.
// - pops() → { count, px }: the discs that came from nothing to over half in one frame
//   since last asked, and the biggest's pixels across, for the endless check (dev).
// The hand-made places are written from the camera too, the points sat at it, so
// nothing in the buffers is bigger than the sky. Specks and places add light
// (alpha nought); a disc is drawn over (alpha one: a dark rock hides the stars).

import * as THREE from 'three';
import { WONDERS, reachOf } from './deep';
import { HOME_AT, HOME_OUT, POSITIONS, REACH } from './layout';
import { MOONS, UNIVERSES } from './universes';
import { LANDMARK_IDS } from './landmarks';
import { NIGHT_GLSL, nightLight } from '../../lib/three/nightSide';
import { SHIMMER } from '../../lib/space/starSky';
import { ASTRA_SKY_LIGHT, STAR_PROFILE, starQuad } from '../../lib/three/starLook';
import { APPARENT, APPARENT_GLSL, apparentOf, phaseOf, pxPerRadian } from '../../lib/space/apparent';
import { SEEN_GLSL, seenUniforms } from './sky/seen';

const REAL_REACHES = 20; // a place is real within this many of its reaches
const REAL_LEAST = 1500; // and never less
const FADE = 0.2; // over this share of the way in, star and real thing blend
const BRIGHT_AT = 4; // full brightness within this many of its realAt
const DIM_LEAST = 0.12; // and never dimmer than this
// the home system's stations: real within this of the camera. 2,500 till 2026-12-12, short of the overview a
// tablet held upright frames the system from (3,040 off, its far stations past it: the ring drawn bare); 3,250
// takes that in, and it moves out with the ring and the edge the overview frames (layout.js's HOME_OUT): 4,530
export const STATION_REAL = 3250 * HOME_OUT;
// A world (a place given its body: r, tones, light) stays real out to this many of its
// realAt, its ball drawn under it from where its star comes in; past it, the ball alone.
// (The owner: “a lot of planets are like blurry or not rendering sometimes”: at realAt a
// world 93 pixels across at 1080p went in a frame to a 20-pixel star.)
export const WORLD_HOLD = 1.5;
const WHITE = new THREE.Color('#ffffff');
export const FAR_SLOTS = 64; // sectors' specks the far layer can hold (universe/budget.js's nearSlots)
const SPECK_DIM = '0.06'; // the dimmest a generated speck goes (expanse/scene/levels.js's speckBright)
const FAR_NIGHT = nightLight(1).map((v) => v.toFixed(4)).join(', '); // a world's night side far off: its full sun here is 1

// each light's own seed for its twinkle, from where it is in the draw (0 … 1): the shader's, so a test can
// say how one wavers (lib/space/starSky.js's shimmerAt, by this seed)
export const twinkleSeed = (i) => {
  const v = i * 0.6180339 + 0.17;
  return v - Math.floor(v);
};

export const realAt = ({ reach, r }) => Math.max(REAL_LEAST, (reach ?? r) * REAL_REACHES);

// 0 nearer than the last fifth (the real thing), 1 at real and past (the star), smoothstep between
export function starK(dist, real) {
  const t = Math.min(1, Math.max(0, (dist - real * (1 - FADE)) / (real * FADE)));
  return t * t * (3 - 2 * t);
}

// how strongly the interface marks a far place, by how far off it is against where it's real (sky/twinkle.js's ring;
// the light itself is drawn by lib/space/apparent.js, with no floor)
export const brightness = (dist, real) => Math.min(1, Math.max(DIM_LEAST, (real * BRIGHT_AT) / Math.max(dist, 1e-6)));

// how a generated speck shows: like a star of the old sky under it (galaxy/sky.js's, most faint,
// a few bright), not a place's marker. Its brightness by how far off it is (`bright`,
// expanse/scene/levels.js's speckBright), times a magnitude of its own (`m`, 0…1, seeded by where
// it is) cubed, so most are faint; its light and its core by that, and from a pixel and a half
// across to eight. (A speck was drawn as a place is, seven pixels at least with a white core at
// full strength however faint: past the far plane nearly every one is at the dimmest, so the
// sectors' 26,000 came out an even snow over the sky.)
export const SPECK_LOOK = { least: 0.2, px: [1.5, 8] };
export function speckLook(bright, m) {
  const lum = bright * (SPECK_LOOK.least + (1 - SPECK_LOOK.least) * m * m * m);
  return { lum, px: SPECK_LOOK.px[0] + (SPECK_LOOK.px[1] - SPECK_LOOK.px[0]) * Math.sqrt(lum) };
}

// every place that can be a star far off: the fandoms' worlds (their
// swatch), the Rick and Morty sector's, the home system's stations (folded
// into home) and every wonder (its colour, or its first) but the big ones,
// which are landmarks (landmarks.js: the Maw, the nebulae, the big stars and
// the home sun)
const stationIds = new Set(UNIVERSES.filter((u) => u.kind === 'core').map((u) => u.id));
export const FAR_STARS = [
  ...[...UNIVERSES, ...MOONS].map((u) => ({ id: u.id, at: POSITIONS[u.id], reach: REACH[u.id], color: u.swatch, sector: u.sector ?? 'main', ...(stationIds.has(u.id) ? { station: true } : {}) })),
  ...WONDERS.filter((w) => !LANDMARK_IDS.has(w.id)).map((w) => ({ id: w.id, at: w.at, reach: reachOf(w), color: w.color ?? w.colors?.[0] ?? '#ffb47a', sector: w.sector ?? 'main' })),
];

const VERT = /* glsl */ `
  #define SLOTS ${FAR_SLOTS}
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aK;
  attribute float aBright;
  attribute float aFocus;
  attribute float aKind; // 0 a place, 1 a speck in a slot, 2 a disc
  attribute float aSlot;
  attribute float aR;
  attribute vec3 aLight;
  attribute vec3 aBall; // a world's darker colour, for its ball (nought: a place with none)
  attribute vec4 aBall2; // and its other, and how much of it there is
  uniform float uDpr;
  uniform float uTime;
  uniform float uLive; // 1 twinkling, 0 held still (reduced motion)
  uniform float uHeight; // the frame's pixels tall, as drawn
  uniform float uSkyFar;
  uniform float uFar;
  ${SEEN_GLSL}
  uniform vec4 uSlot[SLOTS]; // a slot's centre from the camera, and how much of it shows
  varying vec3 vColor;
  varying float vK;
  varying float vBright;
  varying float vLum;
  varying float vFocus;
  varying float vDisc;
  varying float vPx;
  varying float vHalo;
  varying vec3 vLight;
  varying vec3 vUp;
  varying float vBall;
  varying float vBallQ;
  varying float vStarQ;
  varying vec3 vTone;
  varying vec4 vTone2;
  varying float vSeed;
  varying float vTw;
  varying float vBeacon;
  varying float vAcross;
  ${APPARENT_GLSL}
  void main() {
    vec3 p = position;
    vBall = 0.0;
    vBallQ = 1.0;
    vStarQ = 1.0;
    vTone = aBall;
    vTone2 = aBall2;
    vSeed = fract(aR * 0.6180339) * 50.0;
    vHalo = 1.0;
    vUp = vec3(0.0, 1.0, 0.0);
    vec3 color = aColor;
    float k = aK;
    float size = aSize;
    float bright = aBright;
    float lum = 1.0; // (a place at full strength; a speck by speckLook)
    vDisc = 0.0;
    vLight = vec3(0.0);
    if (aKind < 0.5 && aR > 0.0) {
      // a world past where it's real: the ball it is at its true size, lit by its own star,
      // handing over to a point of the same light as it falls under a few pixels
      // (its true pixels across, from its real distance: lib/space/apparent.js. Past the far plane its place
      // in the buffer is on the sky's sphere, which says nothing of how far it is)
      float ball = aBright;
      vBall = apparentDisc(ball);
      if (vBall > 0.0) {
        float drawn = max(size, ball);
        vStarQ = drawn / size;
        vBallQ = drawn / ball;
        size = drawn;
        vLight = length(aLight) > 0.0 ? normalize((viewMatrix * modelMatrix * vec4(aLight, 0.0)).xyz) : vec3(0.0);
        vUp = normalize((viewMatrix * modelMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
      }
    } else if (aKind > 0.5 && aKind < 1.5) {
      // a speck: where its sector's slot is, on the sky, past the far plane only
      vec4 slot = uSlot[int(aSlot + 0.5)];
      vec3 rel = slot.xyz + position;
      float d = max(length(rel), 1e-3);
      p = rel / d * uSkyFar;
      float real = max(${REAL_LEAST.toFixed(1)}, aR * ${REAL_REACHES.toFixed(1)});
      float q = ${BRIGHT_AT.toFixed(1)} * real / d;
      bright = clamp(q * q, ${SPECK_DIM}, 1.0);
      // (its own magnitude, from where it is in its sector: speckLook)
      float m = fract(sin(dot(position, vec3(0.12989, 0.78233, 0.37719))) * 43758.5453);
      lum = bright * (${SPECK_LOOK.least.toFixed(2)} + ${(1 - SPECK_LOOK.least).toFixed(2)} * m * m * m);
      size = ${SPECK_LOOK.px[0].toFixed(1)} + ${(SPECK_LOOK.px[1] - SPECK_LOOK.px[0]).toFixed(1)} * sqrt(lum);
      color = aColor * (1.1 + 2.0 * bright);
      k = aK * slot.w * smoothstep(uFar * ${(1 - FADE).toFixed(2)}, uFar, d);
      // (kept only if it would still be at its least seenStops() fainter: sky/seen.js)
      if (lum * exp2(-seenStops()) < ${(Number(SPECK_DIM) * SPECK_LOOK.least).toFixed(4)}) k = 0.0;
    } else if (aKind > 1.5) {
      // a disc: its true size, lit from where its light is
      float d = max(length(position), 1e-3);
      size = aR / d * projectionMatrix[1][1] * uHeight / uDpr;
      vDisc = 1.0;
      bright = aBright; // (a disc's: how rough it is, its seed, or nought)
      vLight = length(aLight) > 0.0 ? normalize((viewMatrix * modelMatrix * vec4(aLight, 0.0)).xyz) : vec3(0.0);
      vUp = normalize((viewMatrix * modelMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); // (the map's up: a giant's bands lie across it)
      if (bright < -1.0) {
        // Project the storm once per point. It can pass behind the limb.
        float ring = sqrt(max(0.0, 1.0 - aBall2.y * aBall2.y));
        vec3 cell = vec3(cos(aBall2.x) * ring, aBall2.y, sin(aBall2.x) * ring);
        vTone = normalize((viewMatrix * modelMatrix * vec4(cell, 0.0)).xyz);
      }
      // a sun (its own light, drawn as hot as a star's disc is) has a corona:
      // its sprite wider than its body, by less as the body grows and by
      // nothing past 240 pixels (a point's size has a top, and a sun that big
      // has the lens's own glare)
      float sun = length(aLight) > 0.0 ? 0.0 : smoothstep(1.7, 2.1, max(aColor.r, max(aColor.g, aColor.b)));
      vHalo = 1.0 + 1.6 * sun * (1.0 - smoothstep(90.0, 240.0, size * uDpr));
      size *= vHalo;
    }
    // its twinkle, as the Star Wars galaxy's stars waver (lib/three/starLook.js's: two slow sines of its own,
    // its colour leaning red and blue by turns), on a place or a speck; a disc is a body, and keeps still
    float sd = fract(float(gl_VertexID) * 0.6180339 + 0.17);
    float ta = fract(sd * 7.31 + 0.17);
    float tb = fract(sd * 13.7 + 0.61);
    float tw = mix(${SHIMMER.rate[0].toFixed(2)}, ${SHIMMER.rate[1].toFixed(2)}, ta);
    float lean = (0.6 * sin(uTime * tw + sd * 40.0) + 0.4 * sin(uTime * tw * (1.618 + 0.4 * tb) + tb * 40.0)) * uLive * (1.0 - vDisc);
    vTw = 1.0 + ${SHIMMER.amp.toFixed(2)} * lean;
    color *= 1.0 + ${SHIMMER.hue.toFixed(2)} * lean * vec3(1.0, 0.0, -1.0);
    vBeacon = aKind < 0.5 ? 1.0 : 0.0; // (a place: the galaxy's beacon, its cross of spikes)
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    // (never cut by the far plane: on foot it's at the landing's sky,
    // footScene's far(), which the stars are well past)
    gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999999);
    float pulse = 1.0; // (no light is made bigger for being aimed at: sky/twinkle.js draws its ring over it)
    // (a star's own width, and its quad: wide enough for the narrowest core the pixels carry, lib/three/starLook.js;
    // a disc and a ball are their true size)
    vAcross = size * uDpr * pulse / vStarQ;
    float quad = vDisc > 0.5 || vBall > 0.0 ? size * uDpr * pulse : ${starQuad('vAcross')};
    gl_PointSize = k > 0.0 ? quad : 0.0;
    if (k <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); // (nothing to draw: off the frame)
    vPx = gl_PointSize;
    vColor = color;
    vK = k;
    vBright = bright;
    vLum = lum;
    vFocus = aFocus;
  }
`;
// (a star: Astra's point, by its light; a disc a ball lit from one side, or
// all over for a star's own)
const FRAG = /* glsl */ `
  // (a world's night side lit by the sky, as it is up close: lib/three/nightSide.js; its full sun here is 1)
  ${NIGHT_GLSL}
  const vec3 NIGHT_LIGHT = vec3(${FAR_NIGHT});
  ${ASTRA_SKY_LIGHT}
  ${STAR_PROFILE}
  float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0)), f.x), f.y);
  }
  varying vec3 vColor;
  varying float vK;
  varying float vBright;
  varying float vLum;
  varying float vFocus;
  varying float vDisc;
  varying float vPx;
  varying float vHalo;
  varying vec3 vLight;
  varying vec3 vUp;
  varying float vBall;
  varying float vBallQ;
  varying float vStarQ;
  varying vec3 vTone;
  varying vec4 vTone2;
  varying float vSeed;
  varying float vTw;
  varying float vBeacon;
  varying float vAcross;
  // A far place and a speck are Astra's point (lib/three/starLook.js's
  // starProfile): two Gaussians across the sprite, with no glare, no white
  // core and no spikes. A place's colour carries its light, worked out from
  // its true size and how far it is (lib/space/apparent.js); none is made
  // brighter or bigger for being a place or for being aimed at, which is
  // the interface's to say (sky/twinkle.js draws its ring over it).
  vec3 starOf(vec2 q) {
    if (length(q) > 1.0) return vec3(0.0);
    return astraSkyLight(vColor * starProfile(q * vPx * 0.5, vAcross) * vLum * vTw);
  }
  void main() {
    if (vK <= 0.0) discard;
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float r = length(q);
    if (r > 1.0) discard;
    if (vDisc > 0.5) {
      // (a sun's sprite is wider than its body by vHalo: the body's own frame)
      vec2 qd = q * vHalo;
      float rd = r * vHalo;
      float px = vPx / vHalo;
      // (a rock's lumps: its edge and its face pushed about by value noise, seeded by it)
      float edge = 1.0;
      vec3 bend = vec3(0.0);
      if (vBright > 0.0) {
        vec2 s = qd * 2.5 + vBright * 37.0;
        edge = 0.82 + 0.18 * vn(vec2(atan(qd.y, qd.x) * 1.3, vBright * 11.0) * 2.0);
        bend = vec3(vn(s) - 0.5, vn(s + 5.2) - 0.5, 0.0) * 1.1;
      }
      // a sun's corona, past its limb: its own colour, falling off fast, gone by the sprite's edge
      vec3 corona = vec3(0.0);
      if (vHalo > 1.001) {
        float t = max(rd - 1.0, 0.0) / (vHalo - 1.0);
        corona = vColor / max(max(vColor.r, max(vColor.g, vColor.b)), 1e-4) * exp(-t * 4.5) * (1.0 - t) * 0.5 * (vHalo - 1.0) / 1.6 * vK;
      }
      if (rd > edge) {
        if (vHalo <= 1.001) discard;
        gl_FragColor = vec4(corona, 0.0);
        return;
      }
      float cover = clamp((edge - rd) * px * 0.5, 0.0, 1.0) * vK;
      float rr = rd / edge;
      vec3 n = normalize(vec3(qd.x / edge, -qd.y / edge, sqrt(max(0.0, 1.0 - rr * rr))) + bend);
      vec3 col = vColor;
      float lit = 1.0;
      vec3 sky = vec3(0.0);
      if (dot(vLight, vLight) > 0.0) {
        lit = 0.04 + 0.96 * max(dot(n, vLight), 0.0);
        // (a world's, not a rock's: rocks keep their dark sides, as the near ones do)
        if (vBright <= 0.0) sky = NIGHT_LIGHT * nightOf(dot(n, vLight));
        if (vBright < -1.0) {
          // A generated gas or ice giant. Resolve the large jets first, then
          // the ripples and the primary vortex as its disc grows.
          if (px > 8.0) {
            float seed = fract((-vBright - 2.0) * 0.071) * 39.0;
            float lat = dot(n, vUp);
            float east = dot(n.xy, vec2(vUp.y, -vUp.x));
            float frequency = abs(vTone2.w);
            float phase = asin(clamp(lat, -1.0, 1.0)) * frequency + 0.27 * seed;
            float deck = smoothstep(8.0, 32.0, px);
            // At a pole or on a small disc the close belts merge.
            float span = px * sqrt(max(0.0, 1.0 - lat * lat)) / frequency;
            float wave = vn(vec2(east * 7.0 + seed, lat * 9.0)) - 0.5;
            float jet = sin(phase + 2.4 * wave) + 0.47 * smoothstep(1.25, 3.5, span) * cos(2.51 * phase - 1.7 * wave);
            bool ice = vTone2.w < 0.0;
            col *= 1.0 + deck * ((ice ? 0.1 : 0.19) * jet * smoothstep(0.45, 1.5, span)
                               + 0.28 * wave + 0.08 * sin(14.5 * lat + wave + 0.46 * seed));
            vec3 eye = (n - vTone) / vTone2.z;
            float north = dot(eye, vUp);
            float radius2 = dot(eye, eye) + 1.35 * north * north + 0.24 * wave;
            float oval = (1.0 - smoothstep(0.12, 1.64, radius2)) * smoothstep(28.0, 72.0, px);
            float rim = 1.0 - smoothstep(0.0, 0.71, abs(radius2 - 1.18));
            col = mix(col, vColor * (ice ? vec3(0.28, 0.41, 0.59) : vec3(1.18, 0.45, 0.21)), oval * 0.86);
            col += vColor * rim * 0.23 * smoothstep(48.0, 97.0, px);
            col += vColor * pow(1.0 - n.z, 3.0) * 0.23 * deck;
          }
        } else if (vBright < 0.0) {
          // a giant's bands of cloud across the map's up, as its mesh has them (seeded by -vBright)
          float lat = dot(n, vUp);
          float ph = -vBright * 6.2831853;
          // (each band's edge pushed about along it, so they're weather, not stripes)
          float wave = vn(vec2(n.x * 5.0 + ph, lat * 9.0)) - 0.5;
          lat += wave * 0.035;
          float band = 0.5 + 0.5 * sin(lat * 28.27 + ph + 0.6 * sin(lat * 23.0 + ph));
          float fine = 0.5 + 0.5 * sin(lat * 77.0 + ph * 3.0 + 1.4 * sin(lat * 31.0 - ph));
          col *= mix(vec3(1.0), vec3(0.62, 0.42, 0.3), band * 0.7 + fine * 0.16);
          // (and one great storm, a red oval in its southern belt)
          vec2 eye = vec2(n.x - 0.28 + wave * 0.1, (lat + 0.3) * 2.3);
          col = mix(col, vColor * vec3(0.86, 0.32, 0.2), exp(-dot(eye, eye) * 46.0) * 0.8);
          // (and a breath of its air at the limb, on the lit side)
          col += vColor * pow(1.0 - n.z, 3.0) * 0.35;
        }
      } else {
        // its own light: brightest and whitest at its middle, dimmer and deeper toward its limb, as a sun's face is
        lit = 0.4 + 0.6 * n.z;
        col = mix(col * vec3(1.0, 0.78, 0.6), col + vec3(0.3) * max(col.r, max(col.g, col.b)), n.z * n.z);
      }
      gl_FragColor = vec4(col * (lit + sky) * cover + corona * (1.0 - cover), cover);
      return;
    }
    if (vBall > 0.0) {
      // a world's ball, drawn over (its own colour, lit from its star, its air at
      // the lit limb), the star it becomes faded in as the ball gets as small as it
      vec2 qb = q * vBallQ;
      float rb = length(qb);
      vec3 ball = vec3(0.0);
      float cover = 0.0;
      if (rb < 1.0) {
        cover = clamp((1.0 - rb) * vPx / vBallQ * 0.5, 0.0, 1.0) * vBall * vK;
        vec3 n = vec3(qb.x, -qb.y, sqrt(1.0 - rb * rb));
        float sun = dot(vLight, vLight) > 0.0 ? dot(n, vLight) : 0.5 * n.z;
        float air = pow(1.0 - n.z, 3.0) * smoothstep(-0.25, 0.35, sun);
        // its two colours mottled in the share its map has them, held to the map's
        // axes (its up, and the way to its star), so they don't swim as the camera moves
        vec3 east = cross(vUp, vLight);
        east = dot(east, east) > 1e-4 ? normalize(east) : vec3(1.0, 0.0, 0.0);
        vec3 w = vec3(dot(n, east), dot(n, vUp), dot(n, cross(east, vUp)));
        float f = vn(w.xy * 2.2 + vSeed) * 0.35 + vn(w.zy * 2.2 + vSeed + 3.7) * 0.35 + vn(w.xz * 5.0 + vSeed) * 0.3;
        float t = mix(0.3, 0.7, 1.0 - vTone2.w);
        vec3 tone = mix(vTone, vTone2.rgb, smoothstep(t - 0.04, t + 0.04, f));
        vec3 sky = dot(vLight, vLight) > 0.0 ? NIGHT_LIGHT * nightOf(sun) : vec3(0.0);
        ball = tone * (0.04 + 0.96 * max(sun, 0.0) + sky) + vColor / max(max(vColor.r, max(vColor.g, vColor.b)), 1e-4) * air * 0.3;
      }
      gl_FragColor = vec4(ball * cover + starOf(q) * (1.0 - vBall) * vK, cover);
      return;
    }
    gl_FragColor = vec4(starOf(q) * vK, 0.0);
  }
`;

export function createFarStars(parent, { places, skyFar, slots = 0, slotSize = 400, discs: discCap = 0, far: farPlane = 45000 }) {
  const n = places.length;
  const nSlots = Math.min(FAR_SLOTS, Math.max(0, slots));
  const slotBase = n; // (places, then the slots' specks, then the discs: specks behind discs, discs drawn over)
  const discBase = n + nSlots * slotSize;
  const total = discBase + discCap;
  const real = places.map((p) => (p.station ? STATION_REAL : realAt(p)));
  const base = places.map((p) => new THREE.Color(p.color).lerp(WHITE, 0.25));
  const attr = (size) => new THREE.BufferAttribute(new Float32Array(total * size), size).setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.BufferGeometry();
  const A = { position: attr(3), aSize: attr(1), aColor: attr(3), aK: attr(1), aBright: attr(1), aFocus: attr(1), aKind: attr(1), aSlot: attr(1), aR: attr(1), aLight: attr(3), aBall: attr(3), aBall2: attr(4) };
  for (const [k, a] of Object.entries(A)) geo.setAttribute(k, a);
  for (let i = 0; i < nSlots * slotSize; i++) {
    A.aKind.array[slotBase + i] = 1;
    A.aSlot.array[slotBase + i] = Math.floor(i / slotSize);
  }
  A.aKind.array.fill(2, discBase, total);
  // a world's ball: its size and its own colours, set once (its light's way is the frame's)
  const world = places.map((p) => Boolean(p.r > 0 && p.tones && !p.station));
  // how much of its star's light each gives back (its own colours' luminance), and its body's radius: a world's
  // own, or a place with no body given its reach's share (layout.js's REACH is 1.9 of a body)
  const lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const tone = places.map((p, i) => (world[i] ? lumOf(p.tones.a) * p.tones.share + lumOf(p.tones.b) * (1 - p.tones.share) : lumOf(base[i].toArray())));
  const bodyR = places.map((p, i) => (world[i] ? p.r : (p.reach ?? p.r ?? 0) / 1.9));
  const tint = base.map((c) => {
    const top = Math.max(c.r, c.g, c.b, 1e-6);
    return [c.r, c.g, c.b].map((v) => 0.49 + 0.51 * Math.sqrt(v / top)); // (Astra's companions: a point leans to white)
  });
  places.forEach((p, i) => {
    if (!world[i]) return;
    A.aR.array[i] = p.r;
    A.aBall.array.set(p.tones.a, i * 3);
    A.aBall2.array.set([...p.tones.b, p.tones.share], i * 4);
  });
  geo.setDrawRange(0, n);
  // In the opaque list (transparent false) just after the sky and before
  // anything else there: with the depth test off a star never hides behind
  // the far plane or the sky, and anything solid drawn after it (a near
  // planet in front of a far one) still covers it. Premultiplied: a star
  // adds its light (alpha nought), a disc is drawn over (alpha one)
  const slotU = Array.from({ length: FAR_SLOTS }, () => new THREE.Vector4(0, 0, 0, 0));
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { uDpr: { value: 1 }, uTime: { value: 0 }, uLive: { value: 1 }, uHeight: { value: 1080 }, uSkyFar: { value: skyFar }, uFar: { value: farPlane }, uSlot: { value: slotU }, ...seenUniforms() },
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    transparent: false,
    depthTest: false,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.name = 'far-stars';
  points.renderOrder = -9;
  points.frustumCulled = false;
  // (a point's size is in the frame's pixels as drawn: the page's px times
  // the ratio the frame is drawn at)
  // (the canvas's height on the page is read once and again only when it's
  // resized: read on every draw, it made the page lay itself out again in
  // the middle of a frame whenever the HUD had written to it)
  const px = new THREE.Vector2();
  let tall = 0; // the canvas's height on the page, once read (0: to read)
  let watched = null;
  let sizes = null;
  points.onBeforeRender = (renderer) => {
    const target = renderer.getRenderTarget();
    const h = target ? target.height : renderer.getDrawingBufferSize(px).y;
    const el = renderer.domElement;
    if (el !== watched) {
      watched = el;
      tall = 0;
      sizes?.disconnect();
      sizes = typeof ResizeObserver === 'function' && el ? new ResizeObserver(() => (tall = 0)) : null;
      sizes?.observe?.(el);
    }
    const page = tall || el?.clientHeight || 0;
    if (sizes) tall = page;
    mat.uniforms.uDpr.value = h / (page || h / renderer.getPixelRatio());
    mat.uniforms.uHeight.value = h;
  };
  parent.add(points);

  const hidden = places.map(() => false); // (what this has done to each group, so it only ever undoes its own)
  const farK = places.map(() => 1); // kOf: 0 real … 1 far
  const index = new Map(places.map((p, i) => [p.id, i]));
  const camAt = new THREE.Vector3();
  let clock = 0;

  // ── the slots: a sector's specks each, placed on the chip from a centre kept here in doubles ──
  const slot = Array.from({ length: nSlots }, () => ({ centre: [0, 0, 0], w: 0, want: 0, rate: Infinity, count: 0 }));
  const range = (attr, from, count) => {
    attr.addUpdateRange(from * attr.itemSize, count * attr.itemSize);
    attr.needsUpdate = true;
  };
  let popCount = 0;
  let popPx = 0;
  const popped = (px) => {
    popCount++;
    popPx = Math.max(popPx, px);
  };
  const setSlot = (i, { centre, at, color, r, count }) => {
    const s = slot[i];
    if (!s) return;
    const m = Math.min(count, slotSize);
    const o = slotBase + i * slotSize;
    s.centre = [centre[0], centre[1], centre[2]];
    s.count = m;
    s.w = 0;
    slotU[i].w = 0;
    s.want = 0;
    s.rate = Infinity;
    A.position.array.set(at.subarray(0, m * 3), o * 3);
    for (let j = 0; j < m; j++) {
      A.aColor.array[(o + j) * 3] = color[j * 3] / 255;
      A.aColor.array[(o + j) * 3 + 1] = color[j * 3 + 1] / 255;
      A.aColor.array[(o + j) * 3 + 2] = color[j * 3 + 2] / 255;
      A.aR.array[o + j] = r[j];
    }
    A.aK.array.fill(1, o, o + m);
    A.aK.array.fill(0, o + m, o + slotSize);
    for (const a of [A.position, A.aColor, A.aR, A.aK]) range(a, o, slotSize);
  };
  // (one speck of a slot on or off: a star gone, blown or torn up, expanse.js's; set again whole by setSlot)
  const setSpeck = (i, j, on) => {
    const s = slot[i];
    if (!s || !(j >= 0 && j < s.count)) return;
    const o = slotBase + i * slotSize + j;
    const v = on ? 1 : 0;
    if (A.aK.array[o] === v) return;
    A.aK.array[o] = v;
    range(A.aK, o, 1);
  };
  const flip = (list, want) => {
    for (const i of list) {
      const s = slot[i];
      if (!s) continue;
      s.want = want;
      s.rate = Infinity;
    }
  };

  // ── the discs: pushed each frame in the map's space, written from the camera ──
  const D = 13; // x y z r cr cg cb lx ly lz alpha key rough
  const pushed = new Float64Array(Math.max(1, discCap * 2) * D);
  const order = new Int32Array(Math.max(1, discCap * 2));
  const dist2 = new Float64Array(Math.max(1, discCap * 2));
  const weather = new Array(order.length); // references into the sector's cached disc looks
  let nPushed = 0;
  let nDiscs = 0;
  const seen = new Map(); // key → alpha last frame (for pops)
  const seenNow = new Map();
  const discs = {
    begin() {
      weather.fill(null, 0, nPushed);
      nPushed = 0;
    },
    push(x, y, z, r, cr, cg, cb, lx, ly, lz, alpha, key = -1, rough = 0, deck = null) {
      if (nPushed >= order.length || !(alpha > 0)) return;
      const o = nPushed * D;
      pushed[o] = x;
      pushed[o + 1] = y;
      pushed[o + 2] = z;
      pushed[o + 3] = r;
      pushed[o + 4] = cr;
      pushed[o + 5] = cg;
      pushed[o + 6] = cb;
      pushed[o + 7] = lx;
      pushed[o + 8] = ly;
      pushed[o + 9] = lz;
      pushed[o + 10] = alpha;
      pushed[o + 11] = key;
      pushed[o + 12] = rough;
      weather[nPushed] = deck;
      const dx = x - camAt.x;
      const dy = y - camAt.y;
      const dz = z - camAt.z;
      dist2[nPushed] = dx * dx + dy * dy + dz * dz;
      order[nPushed] = nPushed;
      nPushed++;
    },
    end() {
      // the nearest `discCap` kept, drawn far to near (an insertion sort: they come nearly sorted frame to frame)
      for (let i = 1; i < nPushed; i++) {
        const v = order[i];
        let j = i - 1;
        while (j >= 0 && dist2[order[j]] < dist2[v]) {
          order[j + 1] = order[j];
          j--;
        }
        order[j + 1] = v;
      }
      const skip = Math.max(0, nPushed - discCap);
      nDiscs = nPushed - skip;
      seenNow.clear();
      let firstDeck = total;
      let lastDeck = -1;
      for (let i = 0; i < nDiscs; i++) {
        const o = order[skip + i] * D;
        const v = discBase + i;
        A.position.setXYZ(v, pushed[o] - camAt.x, pushed[o + 1] - camAt.y, pushed[o + 2] - camAt.z);
        A.aR.setX(v, pushed[o + 3]);
        A.aColor.setXYZ(v, pushed[o + 4], pushed[o + 5], pushed[o + 6]);
        A.aLight.setXYZ(v, pushed[o + 7], pushed[o + 8], pushed[o + 9]);
        A.aK.setX(v, pushed[o + 10]);
        // aBall2 is otherwise only used by the authored places, in their
        // own slots. Values below -1 keep the generated decks separate from
        // the supergiant's roughness and from any previous disc in this slot.
        const deck = weather[order[skip + i]];
        A.aBright.setX(v, deck ? -2 - deck.seed : pushed[o + 12]);
        if (deck) {
          A.aBall2.setXYZW(v, deck.longitude, deck.y, deck.r, deck.bands);
          firstDeck = Math.min(firstDeck, v);
          lastDeck = v;
        }
        const key = pushed[o + 11];
        if (key >= 0) {
          seenNow.set(key, pushed[o + 10]);
          if (pushed[o + 10] > 0.5 && !(seen.get(key) > 0)) popped(discPxAt(Math.sqrt(dist2[order[skip + i]]), pushed[o + 3]));
        }
      }
      seen.clear();
      for (const [k, a] of seenNow) seen.set(k, a);
      if (lastDeck >= firstDeck) range(A.aBall2, firstDeck, lastDeck - firstDeck + 1);
      if (nDiscs) for (const a of [A.position, A.aR, A.aColor, A.aLight, A.aK, A.aBright]) range(a, discBase, nDiscs);
    },
    count: () => nDiscs,
  };
  // (how big a disc is on a 1080-pixel screen at flight.js's field of view: for pops)
  const discPxAt = (d, r) => ((2 * r) / (2 * Math.max(d, r) * Math.tan((34 * Math.PI) / 360))) * 1080;

  return {
    points,
    update(camera, dt = 1 / 60, { focus = null, sector = null, live = true } = {}) {
      clock += dt;
      mat.uniforms.uTime.value = clock;
      mat.uniforms.uLive.value = live ? 1 : 0;
      parent.updateWorldMatrix(true, false);
      parent.worldToLocal(camera.getWorldPosition(camAt));
      // (sat at the camera: what's in the buffers is from it, never bigger than the sky)
      points.position.copy(camAt);
      // (the stations fold into home, the middle of their ring, layout.js's HOME_AT: not into the Sun, wherever it is)
      const sunD = Math.hypot(HOME_AT[0] - camAt.x, HOME_AT[1] - camAt.y, HOME_AT[2] - camAt.z);
      // (the lens in use, in the page's pixels: a cockpit's or a boost's wider one makes a body smaller)
      const perRadian = pxPerRadian(camera.projectionMatrix.elements[5], mat.uniforms.uHeight.value / mat.uniforms.uDpr.value);
      for (let i = 0; i < n; i++) {
        const p = places[i];
        const dx = p.at[0] - camAt.x;
        const dy = p.at[1] - camAt.y;
        const dz = p.at[2] - camAt.z;
        const dist = Math.hypot(dx, dy, dz);
        const here = !sector || !p.sector || p.sector === sector;
        // how far it is (0 real … 1 a star), and how much of a star is drawn
        const k = !here ? 1 : p.station ? starK(sunD, real[i]) : starK(dist, real[i]);
        // how it shows from here: its true size, and its light by that size (lib/space/apparent.js)
        const l = world[i] ? p.light : null;
        const ll = l ? Math.hypot(l[0], l[1], l[2]) : 0;
        const phase = ll > 0 && dist > 0 ? phaseOf(-(l[0] * dx + l[1] * dy + l[2] * dz) / (ll * dist)) : 1;
        const seen = apparentOf({ r: bodyR[i], d: dist, perRadian, brightness: APPARENT.body * tone[i] * phase, solo: !world[i] });
        const shown = here && !p.station && seen.shown ? k : 0;
        farK[i] = k;
        // (a world's ball at its true distance, within the far plane, so its size is its own)
        const s = dist <= 1e-6 ? 0 : world[i] && dist < farPlane * 0.95 ? 1 : skyFar / dist;
        A.position.setXYZ(i, dx * s, dy * s, dz * s);
        if (world[i]) A.aLight.setXYZ(i, ll > 0 ? l[0] / ll : 0, ll > 0 ? l[1] / ll : 0, ll > 0 ? l[2] / ll : 0);
        // (its point's sprite, its true pixels for its ball, and its point's light in its colour: nothing by a floor)
        const light = seen.point > 0 ? seen.peak : 0; // (the shader takes the disc's share off a world's)
        A.aSize.setX(i, seen.across);
        A.aBright.setX(i, world[i] ? seen.px : 0);
        A.aColor.setXYZ(i, tint[i][0] * light, tint[i][1] * light, tint[i][2] * light);
        A.aK.setX(i, shown);
        A.aFocus.setX(i, p.id === focus ? 1 : 0);
        // the real thing hidden once it's all star (or nothing, for another
        // sector or a station far from home); a world held out to WORLD_HOLD
        // of its realAt, its ball under it till then
        const hide = here && world[i] ? dist > real[i] * WORLD_HOLD : k >= 1;
        const g = p.group;
        if (g && hide !== hidden[i]) g.visible = !hide;
        hidden[i] = hide;
      }
      if (n) for (const a of [A.position, A.aSize, A.aBright, A.aColor, A.aK, A.aFocus, A.aLight]) range(a, 0, n);
      // the slots: their centres from the camera, worked out here in doubles, and eased in or out
      let any = false;
      for (let i = 0; i < nSlots; i++) {
        const sl = slot[i];
        // (a slot shown whole is a swap for one just like it, by contract: a new
        // place fades in, fadeSlot; so only a disc can pop)
        if (sl.w !== sl.want) {
          const step = Number.isFinite(sl.rate) ? sl.rate * dt : Infinity;
          sl.w = sl.w < sl.want ? Math.min(sl.want, sl.w + step) : Math.max(sl.want, sl.w - step);
        }
        const u = slotU[i];
        u.set(sl.centre[0] - camAt.x, sl.centre[1] - camAt.y, sl.centre[2] - camAt.z, sl.w);
        if (sl.w > 0 && sl.count) any = true;
      }
      geo.setDrawRange(0, nDiscs ? discBase + nDiscs : any ? discBase : n);
    },
    kOf(id) {
      const i = index.get(id);
      return i === undefined ? null : farK[i];
    },
    slots: nSlots,
    slotSize,
    setSlot,
    setSpeck,
    showSlots: (list) => flip(list, 1),
    hideSlots: (list) => flip(list, 0),
    fadeSlot(i, seconds) {
      const s = slot[i];
      if (!s) return;
      s.want = 1;
      s.rate = seconds > 0 ? 1 / seconds : Infinity;
    },
    slotShown: (i) => slot[i]?.w ?? 0,
    discs,
    // (dev: since last asked)
    pops() {
      const r = { count: popCount, px: popPx };
      popCount = 0;
      popPx = 0;
      return r;
    },
    dispose() {
      places.forEach((p, i) => {
        if (p.group && hidden[i]) p.group.visible = true;
      });
      sizes?.disconnect();
      parent.remove(points);
      geo.dispose();
      mat.dispose();
    },
  };
}
