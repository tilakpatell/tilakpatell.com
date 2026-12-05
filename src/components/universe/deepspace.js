// Deep space, drawn: the wonders deep.js puts out past the home system, each
// where deep.js says and at its radius, and what's between them.
//
// - Aurelia, the ringed gas giant: bands that flow and curl (the noise pushes
//   each latitude's colour about), a great storm the bands wind round, a
//   darker, redder edge and a terminator that fades softly into night, air
//   glowing on its rim, and a wide ring of a hundred ringlets with gaps, lit,
//   thinner where it's backlit, the planet's shadow across it and its shadow
//   on the planet. Glacia, the ice giant, is the same made pale: softer
//   bands under haze, a dark spot with bright clouds by it, a faint ring.
// - Ember and Halcyon, two more suns: a boiling surface in their own colour,
//   bright enough to bloom, a corona with streamers round it and a wide glow
//   that grows stronger the further off you are, so from across the map each
//   still reads as a star. Their planets orbit, lit by them: rock (craters
//   pressed into a height map, lit with relief), ocean (seas, coasts, ice
//   caps, clouds, the sun's glint on the water) and gas.
// - The Maw, the black hole: a shadow of pure black, a thin hard ring of
//   light at its edge, and the far side of its accretion disk bent up over
//   the top and under the bottom (a ring that always faces you, shaped by
//   how the disk is tipped toward you). The disk itself swirls, inner parts
//   faster, white-blue hot inside to red outside, one side brighter where it
//   comes toward you; faint jets run out of the poles. lens() is where it is,
//   for the post's bending of the light round it.
// - The Veil and the Cradle, nebulae: places fixed in the world, drawn by
//   the nebula renderer (./nebula/, one for the whole map, `nebulae` here):
//   far, a volume of gas with its true angle on the sky; near, marched
//   finely with its young stars; inside, fog and wisps round the ship.
// - The Citadel of Ricks, as the show draws it: a great glass dome with a
//   city of pale green towers under it on a bronze saucer, four arms out to
//   smaller domed cities (one riding higher than the rest), a cluster of
//   tall blades hanging under it with cyan light down them and a crystal
//   hanging lowest, beacons round the rim, a portal swirling beside it and
//   council ships circling.
// - The Lantern, a pulsar: a tiny blinding star in a glare with two beams
//   sweeping round it. The Twins, a binary: two suns with a bridge of gas
//   between them. The Wanderer, a rogue planet: dark and ice-crusted, lit by
//   the auroras over its poles, with a faint ring. The Graveyard: a white
//   dwarf with a field of dead hulls turning slowly round it.
// - Names: each wonder's in spaced capitals over a thin line, with what it is
//   under it, at the same size on screen however far off. They show only out
//   of the home system and well clear of the wonder, and fade in and out.
// - Further off still: a few galaxies and a cluster, riding with the camera
//   like the Milky Way (so they never come any closer), each turning in its
//   plane, and two thin streams of tumbling rocks between the wonders.
//
// Lit things are lit in world space from where their light is (the home sun
// at the map's middle, or their own star), so the map can turn under them.
//
// buildDeepSpace({ small, tier }) → { group, update(t, camera, cam, { names, plasmaTime }), lens(), dispose() }
// cam is the camera's position in the map's space (the group's own).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DEEP, WONDERS, binaryAt, planetAt, reachOf } from './deep';
import { systemOf } from './systems';
import { WORLD_LIGHT } from './lighting';
import { spaceSuns } from '../../lib/space/starlight';
import { TILT } from './maw';
import { blackHoleParts } from './blackHole';
import { rng } from './kit';
import { NOISE_GLSL } from './sun';
import { PULSAR_FRAG } from './supernova';
import { parts } from './kit';
import { buildTraffic } from './trafficModels';
import { sharpen } from '../../lib/three/textures';
import { rockHook } from '../../lib/three/rock';
import { citadelModel } from './citadelModel';
import { NEBULAE } from './landmarks';
import { SPIRALS } from './pull';
import { createNebulae } from './nebula';
import { BILLBOARD_VERT, CITADEL_FRAG, CITADEL_GLASS_FRAG, CITADEL_VERT, GLOW_FRAG, HALO_FRAG, HALO_VERT, LABEL_FRAG, LABEL_VERT, PORTAL_FRAG, RING_FRAG, RING_VERT, SKY_FRAG, SKY_VERT, STAR_FRAG, WORLD_FRAG, WORLD_VERT } from './deepspaceShaders';

const { PI, sin, cos, hypot, max, min } = Math;
const TAU = PI * 2;

export const SKY_FAR = 24000; // how far off the background galaxies ride (inside the camera's far plane)
const SKY_SIZE = SKY_FAR / 2200; // (their sizes below are at 2200)
const LABEL_H = 0.15; // a name's height on screen, in clip units (about a thirteenth of the screen)
const LABEL_W = 1024; // a name's row in the atlas, in px
const LABEL_RH = 128;
const HOME_LIGHT = new THREE.Color(1.0, 0.96, 0.9).multiplyScalar(1.55); // the home sun, far out here
// how much of it a giant takes where it is (systems.js: by the square of its distance, never under the
// map's own floor), against the old light, which was the floor's: so the furthest is lit as it was
const giantShare = (id) => (systemOf(id)?.share ?? WORLD_LIGHT.least) / WORLD_LIGHT.least;
// (the world shader has no ambient of its own, so the light of space is all a rogue has: a little over its plain strength)
const ROGUE_LIFT = 2.3;

const SUBTITLE = {
  lantern: 'pulsar',
  twins: 'binary star',
  wanderer: 'rogue planet',
  graveyard: 'white dwarf · wreck field',
  aurelia: 'ringed gas giant',
  glacia: 'ice giant',
  ember: 'orange star · two worlds',
  halcyon: 'blue star · two worlds',
  vesper: 'young violet star',
  chorus: 'newborn star',
  schism: 'green sun',
  maw: 'black hole',
  veil: 'nebula',
  cradle: 'stellar nursery',
  citadel: 'citadel of ricks',
  curvesun: 'the curve’s own star',
  rmportal: 'portal · to the citadel',
  'rmportal-back': 'portal · home',
};

// ── Small painted textures ──

// value noise on a lattice that wraps every `p` cells (p a power of two ≤
// 256), so a texture made of it can tile
function valueNoise(seed) {
  const rand = rng(`noise-${seed}`);
  const G = new Float32Array(256 * 256);
  for (let i = 0; i < G.length; i++) G[i] = rand();
  return (x, y, p = 256) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const x0 = ((xi % p) + p) % p;
    const y0 = ((yi % p) + p) % p;
    const x1 = (x0 + 1) % p;
    const y1 = (y0 + 1) % p;
    const a = G[y0 * 256 + x0];
    const b = G[y0 * 256 + x1];
    const c = G[y1 * 256 + x0];
    const d = G[y1 * 256 + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n, x, y, octaves, p = 256) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    s += amp * n(x * f, y * f, min(256, p * f));
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return s / total;
}
const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function dataTexture(data, w, h, { colour = false, repeat = false, mips = true } = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips;
  t.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  sharpen(t);
  t.needsUpdate = true;
  return t;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  sharpen(t);
  return t;
}

// A gas giant's colour by latitude (south pole at the bottom): belts and
// zones of random widths from its palette, finer bands within them, greyer
// and darker toward the poles.
function bandTexture(colors, seed, { n = 512, soft = 0 } = {}) {
  const rand = rng(`bands-${seed}`);
  const pal = colors.map((c) => new THREE.Color(c).convertLinearToSRGB());
  const rows = [];
  let y = 0;
  let k = 0;
  while (y < n) {
    const w = Math.max(3, Math.round(n * (0.006 + rand() ** 1.6 * 0.045)));
    const a = pal[k % pal.length];
    const b = pal[Math.floor(rand() * pal.length)];
    const c = a.clone().lerp(b, rand() * 0.35).multiplyScalar(0.92 + rand() * 0.16);
    for (let i = 0; i < w && y < n; i++, y++) rows.push(c);
    k += 1 + Math.floor(rand() * 2);
  }
  // smooth the edges between bands (more for a soft, hazy world), and fine streaks
  const blur = 5 + soft;
  const out = new Uint8Array(n * 4);
  const noise = valueNoise(seed.length * 31);
  const polar = pal[pal.length - 1].clone().lerp(new THREE.Color(0.45, 0.47, 0.5), 0.5);
  for (let i = 0; i < n; i++) {
    const acc = new THREE.Color(0, 0, 0);
    let wsum = 0;
    for (let j = -blur; j <= blur; j++) {
      const r = rows[Math.min(n - 1, Math.max(0, i + j))];
      const wt = 1 - Math.abs(j) / (blur + 1);
      acc.r += r.r * wt;
      acc.g += r.g * wt;
      acc.b += r.b * wt;
      wsum += wt;
    }
    acc.multiplyScalar(1 / wsum);
    const lat = (i / (n - 1)) * 2 - 1;
    acc.multiplyScalar(0.93 + 0.14 * fbm(noise, i * 0.09, 3.7, 3) * (soft ? 0.5 : 1));
    acc.lerp(polar, smooth(0.72, 0.97, Math.abs(lat)) * 0.6);
    out.set([Math.min(255, acc.r * 255), Math.min(255, acc.g * 255), Math.min(255, acc.b * 255), 255], i * 4);
  }
  return dataTexture(out, 1, n, { colour: true });
}

// A ring's ringlets, inside to out: colour, and how thick it is (alpha):
// dozens of narrow ringlets, a faint inner ring, a wide dark gap and a thin
// one, faded at both edges.
function ringTexture(colors, seed, { n = 512, faint = false } = {}) {
  const rand = rng(`ring-${seed}`);
  const pal = colors.map((c) => new THREE.Color(c).convertLinearToSRGB());
  const dens = new Float32Array(n).fill(faint ? 0.04 : 0.62);
  const bump = (c, w, a) => {
    for (let i = 0; i < n; i++) {
      const d = (i / (n - 1) - c) / w;
      dens[i] += a * Math.exp(-d * d);
    }
  };
  if (faint) {
    bump(0.28, 0.025, 0.4);
    bump(0.78, 0.012, 0.55);
    bump(0.5, 0.15, 0.06);
  } else {
    for (let i = 0; i < 70; i++) bump(rand(), 0.002 + rand() ** 2 * 0.03, (rand() - 0.45) * 0.5);
  }
  const out = new Uint8Array(n * 4);
  const noise = valueNoise(seed.length * 7 + 3);
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    let d = dens[i];
    if (!faint) {
      d *= 0.35 + 0.65 * smooth(0.12, 0.24, u); // the faint inner ring
      d *= 1 - 0.93 * (smooth(0.6, 0.615, u) - smooth(0.66, 0.675, u)); // the wide gap
      d *= 1 - 0.85 * (smooth(0.86, 0.865, u) - smooth(0.873, 0.878, u)); // the thin one
      d *= 0.85 + 0.3 * fbm(noise, u * 90, 1.3, 2);
    }
    d *= smooth(0, 0.03, u) * (1 - smooth(0.95, 1, u));
    const t = fbm(noise, u * 6, 7.1, 3);
    const c = pal[0].clone().lerp(pal[1 % pal.length], smooth(0.3, 0.7, t)).lerp(pal[2 % pal.length], smooth(0.55, 0.9, d) * 0.5);
    c.multiplyScalar(0.75 + 0.35 * min(1, d));
    out.set([min(255, c.r * 255), min(255, c.g * 255), min(255, c.b * 255), min(255, max(0, d) * 255)], i * 4);
  }
  return dataTexture(out, n, 1, { colour: true });
}

// A rocky world's height (r: craters pressed in, rims raised round them)
// and its darker plains (g), equirectangular.
function craterTexture(w, h, seed) {
  const rand = rng(`craters-${seed}`);
  const noise = valueNoise(seed.length * 13);
  const H = new Float32Array(w * h);
  const M = new Float32Array(w * h);
  const cosLat = new Float32Array(h);
  const sinLat = new Float32Array(h);
  const cosLon = new Float32Array(w);
  const sinLon = new Float32Array(w);
  for (let j = 0; j < h; j++) {
    const lat = ((j + 0.5) / h - 0.5) * PI;
    cosLat[j] = cos(lat);
    sinLat[j] = sin(lat);
  }
  for (let i = 0; i < w; i++) {
    const lon = ((i + 0.5) / w - 0.5) * TAU;
    cosLon[i] = cos(lon);
    sinLon[i] = sin(lon);
  }
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = (i / w) * 8;
      const y = (j / h) * 4;
      H[j * w + i] = 0.5 + (fbm(noise, x, y, 5, 8) - 0.5) * 0.35;
      M[j * w + i] = smooth(0.52, 0.66, fbm(noise, x * 0.5 + 40, y * 0.5 + 40, 4, 4));
    }
  }
  const count = Math.round((w * h) / 520);
  for (let k = 0; k < count; k++) {
    const rho = 0.012 + 0.13 * rand() ** 5;
    const latC = Math.asin(rand() * 2 - 1);
    const lonC = (rand() - 0.5) * TAU;
    const cl = cos(latC);
    const sl = sin(latC);
    const co = cos(lonC);
    const so = sin(lonC);
    const depth = 0.22 * (rho / 0.13) ** 0.3;
    const j0 = Math.max(0, Math.floor(((latC - rho * 1.7) / PI + 0.5) * h));
    const j1 = Math.min(h - 1, Math.ceil(((latC + rho * 1.7) / PI + 0.5) * h));
    for (let j = j0; j <= j1; j++) {
      const span = Math.min(w / 2, Math.ceil(((rho * 1.7) / Math.max(cosLat[j], 0.05) / TAU) * w) + 1);
      const ic = Math.round(((lonC / TAU + 0.5) * w) - 0.5);
      for (let di = -span; di <= span; di++) {
        const i = (((ic + di) % w) + w) % w;
        const cd = cosLat[j] * cl * (cosLon[i] * co + sinLon[i] * so) + sinLat[j] * sl;
        const d = Math.acos(Math.min(1, Math.max(-1, cd))) / rho;
        if (d > 1.7) continue;
        const bowl = d < 1 ? -(1 - d * d) * depth : 0;
        const rim = Math.exp(-(((d - 1) / 0.2) ** 2)) * depth * 0.55;
        H[j * w + i] += bowl + rim;
      }
    }
  }
  const out = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) out.set([Math.min(255, Math.max(0, H[i] * 255)), M[i] * 255, 0, 255], i * 4);
  return dataTexture(out, w, h, { repeat: true });
}

// The background galaxies' pictures, four to a sheet: a grand two-armed
// spiral, a ragged many-armed one, one seen edge-on and a globular cluster.
// Each is built up from soft blobs of light, not dots, so at the few dozen
// pixels it is drawn at it reads as a galaxy: a gold bulge, blue arms wound
// on a logarithmic spiral, dust down each arm's inner edge, pink knots where
// its stars are being born.
function galaxyAtlas(size) {
  const rand = rng('galaxies');
  return canvasTexture(size, size, (g, W) => {
    const S = W / 2;
    const px = S / 256;
    g.globalCompositeOperation = 'lighter';
    const dot = (x, y, r, style) => {
      g.fillStyle = style;
      g.beginPath();
      g.arc(x, y, r, 0, TAU);
      g.fill();
    };
    const glow = (cx, cy, R, stops, sx = 1, sy = 1, turn = 0) => {
      g.save();
      g.translate(cx, cy);
      if (turn) g.rotate(turn);
      g.scale(sx, sy);
      const grd = g.createRadialGradient(0, 0, 0, 0, 0, R);
      for (const [at, c] of stops) grd.addColorStop(at, c);
      g.fillStyle = grd;
      g.fillRect(-R, -R, 2 * R, 2 * R);
      g.restore();
    };
    const puff = (x, y, r, rgb, alpha, sx = 1, sy = 1, turn = 0) => glow(x, y, r, [[0, `rgba(${rgb},${alpha})`], [1, `rgba(${rgb},0)`]], sx, sy, turn);
    const wobble = () => rand() + rand() - 1;
    // tight: the arms' pitch (the tangent of it; smaller winds tighter)
    const spiral = (cx, cy, R, { arms, tight, ragged, n, bar = 0 }) => {
      const r0 = R * 0.09;
      const turns = Math.log(0.94 / 0.09) / tight;
      const at = (k, t, off = 0) => {
        const rr = r0 * Math.exp(tight * turns * t);
        const a = (k / arms) * TAU + turns * t + off;
        return [cx + cos(a) * rr, cy + sin(a) * rr, a];
      };
      // the disc's own faint light, bluer toward its rim
      glow(cx, cy, R, [
        [0, 'rgba(255,214,170,0.4)'],
        [0.25, 'rgba(180,180,230,0.2)'],
        [0.6, 'rgba(120,148,255,0.09)'],
        [1, 'rgba(110,130,255,0)'],
      ]);
      // and the stars between its arms, thinning outward
      for (let i = 0; i < n * 0.25; i++) {
        const rr = R * 0.8 * rand() ** 0.7;
        const a = rand() * TAU;
        puff(cx + cos(a) * rr, cy + sin(a) * rr, R * (0.06 + 0.08 * rand()), '140,165,240', 0.035 * (1 - rr / R));
      }
      // the arms: clouds of young blue-white stars, gold where they leave the bulge
      for (let i = 0; i < n; i++) {
        const t = rand() ** 0.85;
        const [x, y, a] = at(i % arms, t);
        const wide = R * (0.03 + 0.085 * t) * ragged;
        // (fainter close in, where an arm's turns crowd together and would burn out)
        const fade = (1 - t * t * t) * (0.5 + rand()) * (0.22 + 0.78 * t);
        const rgb = t < 0.2 ? '255,212,168' : rand() < 0.6 ? '112,156,255' : '160,190,255';
        // (each cloud drawn out along its arm)
        puff(x + wobble() * wide, y + wobble() * wide, R * (0.022 + 0.075 * t) * (0.7 + 0.6 * rand()), rgb, 0.062 * fade, 1.7, 0.75, a + 1.3);
      }
      // dust down each arm's inner edge
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < n * 0.3; i++) {
        const t = 0.06 + 0.8 * rand();
        const [x, y, a] = at(i % arms, t, -0.24 - 0.14 * rand());
        const wide = R * 0.02 * ragged;
        puff(x + wobble() * wide, y + wobble() * wide, R * (0.012 + 0.04 * t) * (0.7 + 0.6 * rand()), '0,0,0', (0.07 + 0.12 * rand()) * Math.min(1, t / 0.35), 2.2, 0.55, a + 1.3);
      }
      g.globalCompositeOperation = 'lighter';
      // where its stars are born (pink) and the clusters they leave (blue-white)
      for (let i = 0; i < n * 0.16; i++) {
        const t = 0.15 + 0.8 * rand();
        const [x, y] = at(i % arms, t, 0.04);
        const wide = R * (0.012 + 0.04 * t) * ragged;
        const pink = rand() < 0.42;
        puff(x + wobble() * wide, y + wobble() * wide, R * (0.012 + 0.018 * rand()), pink ? '255,90,135' : '205,225,255', pink ? 0.5 : 0.3);
      }
      // single stars, too few to tell apart from far off but there close in
      for (let i = 0; i < n * 0.5; i++) {
        const t = rand() ** 0.7;
        const [x, y] = at(i % arms, t);
        const wide = R * (0.04 + 0.12 * t) * ragged;
        dot(x + wobble() * wide, y + wobble() * wide, (0.4 + rand() * 0.6) * px, `rgba(${200 + rand() * 55},${215 + rand() * 40},255,${0.06 + rand() * 0.2})`);
      }
      // the bulge of old gold stars (drawn out to a bar, if it has one)
      const lean = rand() * TAU;
      glow(cx, cy, R * 0.34, [[0, 'rgba(255,222,174,0.6)'], [0.4, 'rgba(255,190,130,0.22)'], [1, 'rgba(255,170,110,0)']], 1 + bar, 1 - bar * 0.45, lean);
      glow(cx, cy, R * 0.12, [[0, 'rgba(255,246,228,1)'], [0.35, 'rgba(255,224,180,0.7)'], [1, 'rgba(255,200,145,0)']]);
    };
    // a grand two-armed spiral, with a short bar
    spiral(S * 0.5, S * 0.5, S * 0.44, { arms: 2, tight: 0.3, ragged: 0.8, n: 1500, bar: 0.5 });
    // a ragged, many-armed one
    spiral(S * 1.5, S * 0.5, S * 0.42, { arms: 4, tight: 0.48, ragged: 1.5, n: 1700 });
    // edge-on: a halo, a thin bright disc bluer toward its ends, a bulge, and
    // the dust lane across the middle, ragged as dust is
    {
      const cx = S * 0.5;
      const cy = S * 1.5;
      const R = S * 0.44;
      glow(cx, cy, R, [[0, 'rgba(255,222,188,0.42)'], [0.35, 'rgba(236,208,188,0.13)'], [1, 'rgba(200,190,255,0)']], 1, 0.24);
      glow(cx, cy, R, [[0, 'rgba(255,236,208,0.95)'], [0.3, 'rgba(238,220,226,0.6)'], [0.75, 'rgba(165,185,255,0.2)'], [1, 'rgba(140,165,255,0)']], 1, 0.07);
      glow(cx, cy, R * 0.2, [[0, 'rgba(255,240,208,1)'], [0.35, 'rgba(255,214,160,0.55)'], [1, 'rgba(255,196,140,0)']], 1.15, 0.66);
      for (let i = 0; i < 26; i++) {
        const x = cx + wobble() * R * 0.8;
        puff(x, cy + wobble() * R * 0.012, R * (0.012 + 0.014 * rand()), rand() < 0.3 ? '255,110,150' : '205,222,255', 0.4);
      }
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 240; i++) {
        const u = wobble();
        puff(cx + u * R * 0.82, cy + wobble() * R * 0.014 + Math.sin(u * 7) * R * 0.006, R * (0.014 + 0.03 * rand()), '0,0,0', (0.1 + 0.22 * rand()) * (1 - u * u), 2.4, 0.4);
      }
      g.globalCompositeOperation = 'lighter';
    }
    // a globular cluster: old stars crowding to its middle, a few red giants
    // and blue stragglers among them
    glow(S * 1.5, S * 1.5, S * 0.3, [[0, 'rgba(255,240,215,0.75)'], [0.12, 'rgba(255,230,196,0.4)'], [0.4, 'rgba(255,222,186,0.1)'], [1, 'rgba(255,220,180,0)']]);
    for (let i = 0; i < 1900; i++) {
      const rr = S * 0.4 * (rand() * rand()) ** 0.9;
      const a = rand() * TAU;
      const kind = rand();
      const rgb = kind < 0.08 ? '255,170,110' : kind < 0.14 ? '190,214,255' : `255,${225 + rand() * 30},${190 + rand() * 50}`;
      dot(S * 1.5 + cos(a) * rr, S * 1.5 + sin(a) * rr, (0.45 + rand() * 1.1) * px, `rgba(${rgb},${0.15 + rand() * 0.4})`);
    }
  });
}

// The names, one row each: the name in spaced capitals, a thin line, and
// what it is.
function labelAtlas(list) {
  const font = '"Archivo Variable", "Archivo", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  return canvasTexture(LABEL_W, LABEL_RH * list.length, (g, w) => {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    list.forEach(({ name, sub, color }, k) => {
      const y = k * LABEL_RH;
      const cx = w / 2;
      g.shadowColor = 'rgba(0, 0, 0, 0.85)';
      g.shadowBlur = 10;
      g.fillStyle = '#f4f7ff';
      g.font = `600 50px ${font}`;
      if ('letterSpacing' in g) g.letterSpacing = '16px';
      const title = name.toUpperCase();
      g.fillText(title, cx + 8, y + 40);
      const tw = g.measureText(title).width;
      g.shadowBlur = 4;
      const half = Math.min(w * 0.45, tw / 2 + 30);
      const line = g.createLinearGradient(cx - half, 0, cx + half, 0);
      line.addColorStop(0, 'rgba(255,255,255,0)');
      line.addColorStop(0.2, color);
      line.addColorStop(0.8, color);
      line.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = line;
      g.fillRect(cx - half, y + 74, half * 2, 2);
      g.fillStyle = 'rgba(214, 224, 245, 0.82)';
      g.font = `500 21px ${font}`;
      if ('letterSpacing' in g) g.letterSpacing = '7px';
      g.fillText(sub.toUpperCase(), cx + 3.5, y + 101);
    });
  });
}

// ── Building ──

// A rogue planet's aurora: a ring over each pole, curtains of light that
// wander round it, brightest near the pole and fading outward
const AURORA_VERT = `
varying vec3 vP;
void main() {
  vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const AURORA_FRAG = `
uniform float uTime;
uniform vec3 uColor;
uniform float uInner;
uniform float uOuter;
uniform float uSeed;
varying vec3 vP;
${NOISE_GLSL}
void main() {
  float r = length(vP.xz);
  float k = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);
  float a = atan(vP.z, vP.x);
  float band = snoise(vec3(cos(a) * 3.0, sin(a) * 3.0, uTime * 0.12 + uSeed)) * 0.5 + 0.5;
  float fine = snoise(vec3(cos(a) * 11.0, sin(a) * 11.0, uTime * 0.3 + uSeed * 2.0)) * 0.5 + 0.5;
  float curtain = smoothstep(0.0, 0.25, k) * (1.0 - smoothstep(0.45, 1.0, k));
  float v = band * band * (0.5 + 0.5 * fine) * curtain;
  vec3 col = mix(uColor, vec3(0.85, 0.35, 0.95), k * 0.8) * v * 1.8;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
// a binary's bridge of gas: a soft wisp between the two suns, drawn on two
// crossed planes along the line between them (uv.x along it)
const BRIDGE_FRAG = `
uniform float uTime;
uniform vec3 uColor;
varying vec2 vUv;
${NOISE_GLSL}
void main() {
  float across = (vUv.y - 0.5) * 2.0;
  float along = vUv.x;
  float ends = smoothstep(0.0, 0.18, along) * smoothstep(1.0, 0.82, along);
  float pinch = 0.55 + 0.45 * abs(along - 0.5) * 2.0;
  float body = exp(-across * across * 7.0 / pinch);
  float wisp = snoise(vec3(along * 6.0 - uTime * 0.25, across * 3.0, uTime * 0.05)) * 0.5 + 0.5;
  float v = body * ends * (0.45 + 0.55 * wisp);
  gl_FragColor = vec4(uColor * v * 1.4, 1.0);
  #include <colorspace_fragment>
}`;
const UV_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

// The two streams of rock between the wonders, as plain numbers (the mesh
// and the ship's collider, rockHits.js, read the same rocks): each stream a
// gentle S along its length, thickest in the middle, a rock now and then
// much bigger than the rest. The draws from the seeded random are in the
// order they always were, so the streams look as they did.
// → [{ x, y, z, sx, sy, sz, rx, ry, rz, tone, tint, r }]
const DEBRIS_FIELDS = [
  { at: [1800, 60, -1500], dir: [0.62, 0.05, 0.78], len: 700, wide: 90, thick: 20 },
  { at: [-1075, -90, 1650], dir: [0.9, 0.08, -0.42], len: 640, wide: 80, thick: 18 },
];
const DEBRIS_TONES = ['#5d5953', '#4a4743', '#67605a', '#544a40', '#3f3b38', '#6b5a48'];
export function debrisRocks({ small = false } = {}) {
  const rand = rng('deep-debris');
  const per = small ? 160 : 420;
  const rocks = [];
  const norm = (v) => {
    const l = hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (const f of DEBRIS_FIELDS) {
    const dir = norm(f.dir);
    const side = norm(cross(dir, [0, 1, 0]));
    const upv = norm(cross(side, dir));
    for (let n = 0; n < per; n++) {
      const along = (rand() - 0.5) * f.len;
      const thin = 1 - Math.abs(along / (f.len / 2)) * 0.6;
      const across = (rand() + rand() + rand() - 1.5) / 1.5;
      const bend = sin((along / f.len) * PI * 2) * f.wide * 0.6;
      const a = across * f.wide * thin + bend;
      const u = (rand() - 0.5) * f.thick * thin;
      const size = 0.3 + rand() ** 5 * 7;
      const sx = size;
      const sy = size * (0.7 + rand() * 0.5);
      const sz = size * (0.8 + rand() * 0.4);
      const rx = rand() * 6.3;
      const ry = rand() * 6.3;
      const rz = rand() * 6.3;
      const tone = Math.floor(rand() * DEBRIS_TONES.length);
      const tint = 0.85 + rand() * 0.3;
      rocks.push({
        x: f.at[0] + dir[0] * along + side[0] * a + upv[0] * u,
        y: f.at[1] + dir[1] * along + side[1] * a + upv[1] * u,
        z: f.at[2] + dir[2] * along + side[2] * a + upv[2] * u,
        sx,
        sy,
        sz,
        rx,
        ry,
        rz,
        tone,
        tint,
        r: Math.max(sx, sy, sz) * 0.9,
      });
    }
  }
  return rocks;
}
// where the streams have drifted to at `t` (the whole of them together)
export const DEBRIS_DRIFT = (t) => ({ x: sin(t * 0.004) * 6, y: sin(t * 0.003 + 1) * 1.5, z: cos(t * 0.0035) * 5 });

export function buildDeepSpace({ small = false, tier = 'high', renderer = null } = {}) {
  const group = new THREE.Group();
  group.name = 'deep-space';
  const owned = []; // geometries, materials and textures to free
  const own = (x) => {
    owned.push(x);
    return x;
  };
  const ticks = []; // per-frame work: (t, dt, cam) => void
  const uTime = { value: 0 };
  const uPlasmaTime = { value: 0 };
  const homeW = { value: new THREE.Vector3() }; // the home sun, in world space
  const lightOf = new Map(); // a wonder's id → its star's world position, for its planets
  const mesh = (geo, mat, parent, order = 0) => {
    const m = new THREE.Mesh(own(geo), own(mat));
    m.renderOrder = order;
    parent.add(m);
    return m;
  };
  const shader = (vert, frag, uniforms, opts = {}) => new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uTime, ...uniforms }, ...opts });
  const additive = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending };
  const premultiplied = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
  const seg = (big, low) => (small ? low : big);
  // a storm: where it is on the planet (a direction) and how big (radians, about)
  const storm = (x, y, z, size) => {
    const d = new THREE.Vector3(x, y, z).normalize();
    return new THREE.Vector4(d.x, d.y, d.z, size);
  };

  // the planets' material: GAS/ICE/ROCK/OCEAN, lit from `light`
  const world = (kind, { light, lightColor = HOME_LIGHT, radius, ...u }) =>
    shader(
      WORLD_VERT,
      WORLD_FRAG,
      {
        uLight: light,
        uLightColor: { value: lightColor },
        uRim: { value: new THREE.Color(u.rim ?? '#9fc4ff') },
        uRimStrength: { value: u.rimStrength ?? 0.6 },
        uDusk: { value: new THREE.Color(u.dusk ?? '#ff9a6a') },
        uBase: { value: new THREE.Color(u.base ?? '#888888') },
        uAccent: { value: new THREE.Color(u.accent ?? '#aa6644') },
        uBands: { value: u.bands ?? null },
        uTex: { value: u.tex ?? null },
        uStorm: { value: u.storm ?? new THREE.Vector4(0, 0, 1, 0.01) },
        uTurb: { value: u.turb ?? 0.05 },
        uOval: { value: u.oval ?? 0 },
        uSeed: { value: u.seed ?? 0 },
        uRadius: { value: radius },
        uRingSpan: { value: new THREE.Vector2(...(u.ringSpan ?? [2, 3])) },
        uRingTex: { value: u.ringTex ?? null },
      },
      { defines: { [kind]: '', ...(kind === 'ICE' ? { GAS: '' } : {}), ...(u.ringTex ? { RING_SHADOW: '' } : {}) } },
    );
  const halo = (parent, radius, color, light, { reach = 1.1, strength = 0.9 } = {}) => {
    const mat = shader(HALO_VERT, HALO_FRAG, { uColor: { value: new THREE.Color(color) }, uLight: light, uReach: { value: reach }, uRadius: { value: radius }, uStrength: { value: strength } }, { ...additive, side: THREE.BackSide });
    return mesh(new THREE.SphereGeometry(radius * reach, seg(80, 48), seg(48, 28)), mat, parent, 2);
  };
  const ring = (parent, radius, [inner, outer], tex, light, opacity = 1) => {
    const geo = new THREE.RingGeometry(radius * inner, radius * outer, seg(192, 112), 1).rotateX(-PI / 2);
    const mat = shader(RING_VERT, RING_FRAG, { uRing: { value: tex }, uLight: light, uLightColor: { value: HOME_LIGHT }, uInner: { value: radius * inner }, uOuter: { value: radius * outer }, uRadius: { value: radius }, uOpacity: { value: opacity } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    return mesh(geo, mat, parent, 3);
  };
  const facingQuad = (size, frag, uniforms, parent, opts = additive, order = 1) => {
    const m = mesh(new THREE.PlaneGeometry(size * 2, size * 2), shader(BILLBOARD_VERT, frag, uniforms, opts), parent, order);
    return m;
  };

  const wonderGroups = {};
  const place = (w) => {
    const g = new THREE.Group();
    g.name = `deep-${w.id}`;
    g.userData.wonder = w.id;
    g.position.set(...w.at);
    group.add(g);
    wonderGroups[w.id] = g;
    return g;
  };

  // ── the giants ──
  const giant = (w) => {
    const g = place(w);
    const ice = w.kind === 'ice-giant';
    const tilt = new THREE.Group();
    tilt.rotation.set(ice ? -0.32 : 0.36, 0, ice ? 0.2 : -0.24);
    g.add(tilt);
    const ringSpan = ice ? [1.55, 1.92] : [1.3, 2.25];
    const ringTex = own(ringTexture(ice ? ['#c8e6f5', '#8fb8d6', '#ffffff'] : [w.colors[2], w.colors[0], w.colors[1]], w.id, { faint: ice }));
    const bands = own(bandTexture(w.colors, w.id, { soft: ice ? 6 : 0 }));
    const mat = world(ice ? 'ICE' : 'GAS', {
      light: homeW,
      // (the home sun's light this far out, by the square of the distance: systems.js's share of it)
      lightColor: HOME_LIGHT.clone().multiplyScalar(giantShare(w.id)),
      radius: w.r,
      bands,
      base: ice ? '#b6e2f6' : w.colors[0],
      accent: ice ? '#1d4f8c' : '#d2583a',
      rim: ice ? '#9fe3ff' : '#ffe2b8',
      rimStrength: ice ? 0.6 : 0.3,
      dusk: ice ? '#9ab8ff' : '#ff8a55',
      storm: ice ? storm(0.62, -0.42, 0.66, 0.13) : storm(0.55, 0.34, 0.75, 0.15),
      turb: ice ? 0.016 : 0.04,
      oval: ice ? 0 : 0.56,
      seed: ice ? 3.1 : 7.7,
      ringTex: ice ? null : ringTex,
      ringSpan,
    });
    const body = mesh(new THREE.SphereGeometry(w.r, seg(128, 72), seg(96, 48)), mat, tilt);
    halo(tilt, w.r, ice ? '#7fd8ff' : '#ffd3a0', homeW, { reach: ice ? 1.07 : 1.045, strength: ice ? 0.75 : 0.42 });
    ring(tilt, w.r, ringSpan, ringTex, homeW, ice ? 0.6 : 0.95);
    // turned so the storm starts on the side toward home, just round the morning edge
    const home = new THREE.Vector3(...w.at).negate().applyQuaternion(new THREE.Quaternion().setFromEuler(tilt.rotation).invert());
    const s = mat.uniforms.uStorm.value;
    const phase = Math.atan2(home.x, home.z) - Math.atan2(s.x, s.z) - 0.5;
    const spin = ice ? 0.01 : 0.007;
    ticks.push((t) => (body.rotation.y = phase + t * spin));
  };

  // ── the suns and their worlds ──
  const rockTex = own(craterTexture(seg(512, 256), seg(256, 128), 'rock'));
  const starMaterial = (color, seed) => shader(WORLD_VERT, STAR_FRAG, { uTime: uPlasmaTime, uColor: { value: color }, uSeed: { value: seed } });
  const sun = (w) => {
    const g = place(w);
    const color = new THREE.Color(w.color);
    const light = { value: new THREE.Vector3() };
    lightOf.set(w.id, light);
    const surface = mesh(new THREE.SphereGeometry(w.r, seg(96, 56), seg(64, 36)), starMaterial(color, w.r * 0.37), g);
    const reach = 13;
    facingQuad(w.r * reach, GLOW_FRAG, { uR: { value: w.r }, uColor: { value: color }, uSeed: { value: w.r }, uReach: { value: reach } }, g);
    // the light it gives its planets: its colour, toward white
    const lightColor = color.clone().lerp(new THREE.Color(1, 1, 1), 0.55).multiplyScalar(1.6);
    w.planets.forEach((pl, i) => {
      const at = planetAt(w, pl);
      const holder = new THREE.Group();
      holder.position.set(at[0] - w.at[0], at[1] - w.at[1], at[2] - w.at[2]);
      holder.rotation.set(0.25 * (i ? -1 : 1), 0, 0.15);
      g.add(holder);
      // going round its sun (deep.js's planetAt, the solid's own clock)
      ticks.push((t) => holder.position.fromArray(planetAt(w, pl, t)).sub(g.position));
      const base = new THREE.Color(pl.color);
      const kind = pl.kind === 'rock' ? 'ROCK' : pl.kind === 'ocean' ? 'OCEAN' : 'GAS';
      const look = {
        ROCK: { base: pl.color, accent: `#${base.clone().multiplyScalar(0.7).getHexString()}`, tex: rockTex, rim: '#d8c8b8', rimStrength: 0.12 },
        OCEAN: { base: pl.color, accent: '#9a8458', rim: '#8cc8ff', rimStrength: 0.85 },
        GAS: { bands: own(bandTexture([pl.color, `#${base.clone().multiplyScalar(0.62).getHexString()}`, `#${base.clone().lerp(new THREE.Color(1, 1, 1), 0.45).getHexString()}`], `${w.id}-${i}`)), accent: `#${base.clone().lerp(new THREE.Color(1, 1, 1), 0.6).getHexString()}`, rim: pl.color, rimStrength: 0.7, storm: storm(0.7, 0.3, 0.65, 0.12), turb: 0.06 },
      }[kind];
      const body = mesh(new THREE.SphereGeometry(pl.r, seg(72, 44), seg(48, 28)), world(kind, { light, lightColor, radius: pl.r, seed: i * 5.3 + w.r, dusk: '#ff8f66', ...look }), holder);
      const spin = 0.02 + i * 0.012;
      ticks.push((t) => (body.rotation.y = t * spin + i));
    });
    ticks.push((t) => (surface.rotation.y = t * 0.025));
  };

  // ── the black hole ──
  const maw = WONDERS.find((w) => w.kind === 'black-hole');
  const lensAt = { at: new THREE.Vector3(...(maw?.at ?? [0, 0, 0])), r: maw?.r ?? 0 };
  const blackHole = (w) => {
    const g = place(w);
    // (one drawing, the generated universe's black holes too: blackHole.js)
    const hole = blackHoleParts({ r: w.r, disk: w.disk, uTime, segments: seg(192, 112) });
    hole.tilt.rotation.set(...TILT); // (maw.js: its pull goes round the way the disk does)
    hole.aim();
    g.add(hole.tilt);
    for (const p of hole.parts) mesh(p.geometry, p.material, p.tilted ? hole.tilt : g, p.order);
  };

  // ── the nebulae: one renderer for the map (./nebula/), every one a place ──
  const nebulae = createNebulae({ renderer, tier });
  group.add(nebulae.group);
  for (const s of SPIRALS) nebulae.add(s); // (the spirals round the two great portals: pull.js)
  const nebula = (w) => {
    place(w); // (its group: the place its name, aim and far star read)
    const d = NEBULAE.find((x) => x.id === w.id);
    if (d) nebulae.add(d);
  };

  // ── the Death Star ──
  // a traffic model, many times in one draw a part: the model's meshes
  // instanced, each placed by its own matrix under the instance's
  function instancedFleet(kind, count, parent) {
    const model = buildTraffic(kind);
    model.group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.group.matrixWorld).invert();
    const parts = [];
    model.group.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, count);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      parent.add(im);
      parts.push({ im, rel: inv.clone().multiply(o.matrixWorld) });
    });
    const tmp = new THREE.Matrix4();
    return {
      model,
      set(i, matrix) {
        for (const p of parts) p.im.setMatrixAt(i, tmp.multiplyMatrices(matrix, p.rel));
      },
      commit(t) {
        model.update(t);
        for (const p of parts) {
          p.im.instanceMatrix.needsUpdate = true;
          p.im.computeBoundingSphere();
        }
      },
      dispose() {
        model.dispose();
      },
    };
  }
  const fleets = [];

  const citadel = (w) => {
    const g = place(w);
    const k = w.r / 18; // drawn for a radius of 18
    const pieces = [];
    const add = (geo, part) => {
      const n = geo.attributes.position.count;
      const flat = geo.index ? geo : geo;
      flat.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1));
      for (const name of Object.keys(flat.attributes)) if (!['position', 'normal', 'aPart'].includes(name)) flat.deleteAttribute(name);
      pieces.push(flat.index ? flat.toNonIndexed() : flat);
    };
    const glass = [];
    const r = rng('citadel');
    // A domed disc: a bronze saucer, a glass dome on it with ribs, a ring
    // of light round its rim, and a city under the glass. at: its middle
    // (in units of k), R its radius, H the dome's height.
    const station = (at, R, H, { ribs = 8, towers = 60 } = {}) => {
      const [cx, cy, cz] = at;
      const base = [
        [0, -R * 0.36],
        [R * 0.3, -R * 0.34],
        [R * 0.62, -R * 0.24],
        [R * 0.9, -R * 0.1],
        [R * 1.04, -R * 0.02],
        [R * 1.05, R * 0.03],
        [R * 0.98, R * 0.04],
      ].map(([x, y]) => new THREE.Vector2(x * k, y * k));
      add(new THREE.LatheGeometry(base, seg(48, 28)).translate(cx * k, cy * k, cz * k), 0);
      add(new THREE.TorusGeometry(R * 1.05 * k, 0.09 * k * Math.max(1, R / 8), 6, seg(64, 32)).rotateX(PI / 2).translate(cx * k, (cy + R * 0.005) * k, cz * k), 3);
      // the dome, its ribs and its crown ring
      const dome = new THREE.SphereGeometry(1, seg(48, 28), seg(16, 10), 0, TAU, 0, PI / 2).scale(R * k, H * k, R * k).translate(cx * k, (cy + R * 0.04) * k, cz * k);
      dome.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(dome.attributes.position.count).fill(7), 1));
      glass.push(dome);
      const crown = 0.27;
      for (let i = 0; i < ribs; i++) {
        const a = (i / ribs) * TAU + 0.2;
        const pts = [];
        for (let j = 0; j <= 10; j++) {
          const rr = R * (1 - (1 - crown) * (j / 10));
          const y = H * Math.sqrt(Math.max(0, 1 - (rr / R) ** 2));
          pts.push(new THREE.Vector3((cx + Math.cos(a) * rr) * k, (cy + R * 0.04 + y) * k, (cz + Math.sin(a) * rr) * k));
        }
        add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.11 * k * Math.max(1, R / 8), 5, false), 1);
      }
      for (const lat of [0.62, crown]) {
        const rr = R * lat;
        const y = H * Math.sqrt(1 - lat * lat);
        add(new THREE.TorusGeometry(rr * k, 0.1 * k * Math.max(1, R / 8), 5, seg(48, 24)).rotateX(PI / 2).translate(cx * k, (cy + R * 0.04 + y) * k, cz * k), 1);
      }
      // the city under the glass: towers of pale green, kept inside the dome
      for (let i = 0; i < towers; i++) {
        const rr = Math.sqrt(r()) * R * 0.86;
        const a = r() * TAU;
        const top = H * Math.sqrt(Math.max(0, 1 - (rr / R) ** 2)) * (0.35 + r() * 0.55);
        const w2 = (0.35 + r() * 0.5) * Math.max(0.6, R / 10);
        const geo = r() < 0.35 ? new THREE.CylinderGeometry(w2 * 0.5 * k, w2 * 0.55 * k, top * k, 8) : new THREE.BoxGeometry(w2 * k, top * k, w2 * (0.6 + r() * 0.6) * k);
        add(geo.translate((cx + Math.cos(a) * rr) * k, (cy + R * 0.04 + top / 2) * k, (cz + Math.sin(a) * rr) * k), 4);
      }
    };
    // the great dome in the middle
    station([0, 0, 0], 12.5, 5.4, { ribs: 10, towers: small ? 70 : 140 });
    // under it, a deep bronze hull stepping down to the towers
    const under = [
      [0, -7.6],
      [2.6, -7.4],
      [4.4, -6.6],
      [6.2, -5.4],
      [7.4, -4.5],
    ].map(([x, y]) => new THREE.Vector2(x * k, y * k));
    add(new THREE.LatheGeometry(under, seg(40, 24)), 0);
    // the arms, out to four smaller domes, level and a quarter turn apart,
    // as the model has them (deep.js's CITADEL_PARTS)
    const ARMS = [0, 1, 2, 3].map((i) => ({ a: 0.25 + (i * PI) / 2, len: 20.9, R: 3.2, H: 1.5, rise: 0.25 }));
    for (const arm of ARMS) {
      const dir = new THREE.Vector3(Math.cos(arm.a), 0, Math.sin(arm.a));
      const from = dir.clone().multiplyScalar(11.4).setY(-0.6);
      const to = dir.clone().multiplyScalar(arm.len).setY(arm.rise - arm.R * 0.2);
      const mid = from.clone().lerp(to, 0.5);
      const len = from.distanceTo(to);
      const look = new THREE.Matrix4().lookAt(from, to, new THREE.Vector3(0, 1, 0));
      const q = new THREE.Quaternion().setFromRotationMatrix(look);
      const beam = (w2, h2, part, off = [0, 0]) => {
        const geo = new THREE.BoxGeometry(w2 * k, h2 * k, len * k);
        // tapered toward the station
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const t = pos.getZ(i) / (len * k) + 0.5; // 0 at the far end (lookAt faces -z)
          pos.setX(i, pos.getX(i) * (0.65 + 0.35 * t));
        }
        geo.computeVertexNormals();
        geo.translate(off[0] * k, off[1] * k, 0);
        geo.applyQuaternion(q);
        geo.translate(mid.x * k, mid.y * k, mid.z * k);
        add(geo, part);
      };
      beam(2.2, 1.3, 0);
      beam(0.9, 0.5, 1, [0, -1.2]);
      beam(0.14, 0.14, 3, [0.7, 0.68]);
      beam(0.14, 0.14, 3, [-0.7, 0.68]);
      // running lights near the root
      for (let i = 0; i < 3; i++) {
        const at2 = from.clone().lerp(to, 0.12 + i * 0.07);
        add(new THREE.SphereGeometry(0.22 * k, 6, 4).translate(at2.x * k, (at2.y + 0.8) * k, at2.z * k), 5);
      }
      station([to.x, to.y, to.z], arm.R, arm.H, { ribs: 6, towers: small ? 16 : 34 });
    }
    // the towers hanging under it, a cluster of tall tapered blades with cyan
    // strips down them, and the crystal hanging lowest
    const BLADES = [
      [0, 0, 7.5, 1.5],
      [2.6, 0.4, 6, 1.2],
      [-2.2, 1.6, 6.8, 1.15],
      [0.6, -2.6, 5.5, 1.1],
      [-1.6, -1.9, 4.8, 1],
      [1.9, 2.3, 5, 0.95],
    ];
    for (const [bx, bz, h, wd] of BLADES) {
      const geo = new THREE.CylinderGeometry(wd * k, wd * 0.35 * k, h * k, 5);
      add(geo.translate(bx * k, (-6 - h / 2) * k, bz * k), 0);
      // a strip down the face toward the outside
      const a = Math.atan2(bz, bx || 0.01);
      const sx = bx + Math.cos(a) * wd * 0.72;
      const sz = bz + Math.sin(a) * wd * 0.72;
      add(new THREE.BoxGeometry(0.16 * k, h * 0.82 * k, 0.16 * k).translate(sx * k, (-6 - h * 0.45) * k, sz * k), 3);
    }
    add(new THREE.ConeGeometry(0.75 * k, 3.5 * k, 6).rotateX(PI).translate(0, -13.2 * k, 0), 6);
    // masts with beacons round the great dome's rim
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + 0.6;
      const x = Math.cos(a) * 12.8;
      const z = Math.sin(a) * 12.8;
      const len = 1.6 + (i % 3) * 0.7;
      add(new THREE.CylinderGeometry(0.05 * k, 0.1 * k, len * k, 5).translate(x * k, (0.4 + len / 2) * k, z * k), 1);
      add(new THREE.SphereGeometry(0.2 * k, 6, 4).translate(x * k, (0.4 + len) * k, z * k), 2);
    }
    const geo = mergeGeometries(pieces);
    for (const p of pieces) p.dispose();
    const hull = mesh(geo, shader(CITADEL_VERT, CITADEL_FRAG, { uLight: homeW, uLightColor: { value: HOME_LIGHT }, uK: { value: k } }), g);
    const glassGeo = mergeGeometries(glass.map((d) => d.toNonIndexed()));
    for (const d of glass) d.dispose();
    const dome = mesh(glassGeo, shader(CITADEL_VERT, CITADEL_GLASS_FRAG, { uLight: homeW, uLightColor: { value: HOME_LIGHT }, uK: { value: k } }, { transparent: true, depthWrite: false, side: THREE.DoubleSide }), g, 1);
    // the Citadel as modelled for the site (citadelModel.js) takes over from
    // the built one once it's loaded, fetched only when you come within a few
    // thousand units of it
    let fetched = false;
    ticks.push((t, dt, cam) => {
      if (fetched || !cam || hypot(cam.x - w.at[0], cam.y - w.at[1], cam.z - w.at[2]) > 3000) return;
      fetched = true;
      citadelModel(g, k, owned).then((ok) => ok && (hull.visible = dome.visible = false));
    });
    // the warm haze it hangs in, as the show paints its sky: a soft glow
    // that always faces you, behind and round it
    const haze = mesh(
      new THREE.PlaneGeometry(1, 1).scale(150 * k, 150 * k, 1),
      shader(
        BILLBOARD_VERT,
        `uniform float uR;
        varying vec2 vC;
        void main() {
          float r = length(vC);
          // (down to nothing by the quad's edge: close in, the post's lift would show its square)
          float a = (exp(-r * r * 3.2) * 0.42 + exp(-r * r * 12.0) * 0.18) * (1.0 - smoothstep(0.6, 1.0, r));
          gl_FragColor = vec4(vec3(0.62, 0.32, 0.1) * a, a);
        }`,
        { uR: { value: 75 * k } },
        { ...premultiplied },
      ),
      g,
      -1,
    );
    haze.frustumCulled = false;
    // a portal beside it, the council's ships coming and going
    const portalAt = new THREE.Vector3(30 * k, 6 * k, 22 * k);
    const portal = mesh(new THREE.PlaneGeometry(9 * k, 9 * k), shader('varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', PORTAL_FRAG, {}, { ...premultiplied, side: THREE.DoubleSide }), g, 2);
    portal.position.copy(portalAt);
    portal.lookAt(portalAt.clone().add(new THREE.Vector3(-portalAt.z, 0, portalAt.x)).add(g.position));
    // council ships circling, clear of the arms
    const count = small ? 3 : 5;
    const fleet = instancedFleet('councilship', count, g);
    fleets.push(fleet);
    const orbits = Array.from({ length: count }, (_, i) => ({ r: (36 + i * 2.6) * k, tilt: (i % 2 ? -1 : 1) * (0.12 + i * 0.05), speed: 0.09 - i * 0.007, phase: i * 1.37, size: 0.55 + (i % 3) * 0.1 }));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const at = new THREE.Vector3();
    const s = new THREE.Vector3();
    const qt = new THREE.Quaternion();
    ticks.push((t) => {
      orbits.forEach((o, i) => {
        const a = o.phase + t * o.speed;
        qt.setFromEuler(e.set(o.tilt, 0, 0));
        at.set(cos(a) * o.r, sin(t * 0.3 + i) * 0.6 * k, -sin(a) * o.r).applyQuaternion(qt);
        // nose along the way it's going (anticlockwise seen from above)
        q.setFromEuler(e.set(0, a + PI, 0));
        q.premultiply(qt);
        m.compose(at, q, s.setScalar(o.size));
        fleet.set(i, m);
      });
      fleet.commit(t);
    });
  };

  // ── a pulsar ──
  // a tiny blinding star, and its glare with two beams sweeping round it
  // (the supernova's own pulsar shader, grown up)
  const pulsar = (w) => {
    const g = place(w);
    const color = new THREE.Color(w.color);
    const light = { value: new THREE.Vector3() };
    lightOf.set(w.id, light);
    const star = mesh(new THREE.SphereGeometry(w.r, seg(32, 20), seg(20, 14)), starMaterial(color.clone().multiplyScalar(1.5), 9.1), g);
    const reach = 30;
    const beams = facingQuad(w.r * reach, PULSAR_FRAG, { uR: { value: w.r * reach }, uT: { value: 0 }, uK: { value: 1.2 } }, g);
    ticks.push((t) => {
      beams.material.uniforms.uT.value = t;
      star.rotation.y = t * 0.4;
    });
  };

  // ── a binary star ──
  // two suns close together, each with its corona, and a bridge of gas
  // drawn between them on two crossed planes
  const binary = (w) => {
    const g = place(w);
    const light = { value: new THREE.Vector3() };
    lightOf.set(w.id, light);
    // (the two going round each other: deep.js's binaryAt, the same clock
    // that moves their solids, so the bridge of gas turns with them)
    const suns = [
      { r: w.r, color: w.color, which: 'a', seed: 4.2 },
      { r: w.pair.r, color: w.pair.color, which: 'b', seed: 6.6 },
    ];
    const holders = [];
    for (const sn of suns) {
      const c = new THREE.Color(sn.color);
      const holder = new THREE.Group();
      g.add(holder);
      holders.push([holder, sn.which]);
      const surface = mesh(new THREE.SphereGeometry(sn.r, seg(72, 44), seg(48, 28)), starMaterial(c, sn.seed), holder);
      const reach = 11;
      facingQuad(sn.r * reach, GLOW_FRAG, { uR: { value: sn.r }, uColor: { value: c }, uSeed: { value: sn.r }, uReach: { value: reach } }, holder);
      ticks.push((t) => (surface.rotation.y = t * 0.03 + sn.seed));
    }
    const bridgeMat = shader(UV_VERT, BRIDGE_FRAG, { uColor: { value: new THREE.Color(w.color).lerp(new THREE.Color(w.pair.color), 0.4) } }, { ...additive, side: THREE.DoubleSide });
    const bridgeGeo = new THREE.PlaneGeometry(w.pair.apart * 0.98, w.r * 1.6);
    const bridge = new THREE.Group();
    g.add(bridge);
    for (const roll of [0, PI / 2]) {
      const m = mesh(bridgeGeo, bridgeMat, bridge, 2);
      m.rotation.x = roll;
    }
    const orbit = (t) => {
      const at = binaryAt(w, t);
      for (const [holder, which] of holders) holder.position.set(at[which][0] - w.at[0], at[which][1] - w.at[1], at[which][2] - w.at[2]);
      // (midway between the two, along the line through them)
      bridge.position.set((at.a[0] + at.b[0]) / 2 - w.at[0], 0, (at.a[2] + at.b[2]) / 2 - w.at[2]);
      bridge.rotation.y = -Math.atan2(at.b[2] - at.a[2], at.b[0] - at.a[0]);
    };
    orbit(0);
    ticks.push(orbit);
  };

  // ── a rogue planet ──
  // a dark, ice-crusted world with no sun of its own, lit by its auroras (a
  // ring of curtains over each pole) and a thin faint ring
  const rogue = (w) => {
    const g = place(w);
    const tilt = new THREE.Group();
    tilt.rotation.set(0.42, 0, 0.3);
    g.add(tilt);
    // (no star, so no day side: the light of space alone, lib/space/starlight.js, from the way
    // the home sun lies as good as any; it was lit as a sun's world before, at the giants' strength)
    const mat = world('ROCK', { light: homeW, lightColor: new THREE.Color(...spaceSuns().key).multiplyScalar(ROGUE_LIFT), radius: w.r, base: w.colors[0], accent: w.colors[1], tex: rockTex, rim: w.colors[2], rimStrength: 1.2, dusk: '#2a3a60', seed: 5.5 });
    const body = mesh(new THREE.SphereGeometry(w.r, seg(96, 56), seg(64, 36)), mat, tilt);
    halo(tilt, w.r, w.colors[2], homeW, { reach: 1.06, strength: 0.5 });
    // (an auroral oval over each pole, hanging just off the cap, as one reads from orbit)
    const inner = w.r * 0.45;
    const outer = w.r * 1.0;
    for (const pole of [1, -1]) {
      const m = mesh(new THREE.RingGeometry(inner, outer, seg(96, 48), 1).rotateX(-PI / 2), shader(AURORA_VERT, AURORA_FRAG, { uColor: { value: new THREE.Color(w.colors[2]) }, uInner: { value: inner }, uOuter: { value: outer }, uSeed: { value: pole * 3.3 } }, { ...additive, side: THREE.DoubleSide }), tilt, 2);
      m.position.y = pole * w.r * 0.9;
    }
    const ringTex = own(ringTexture(['#b9d8f0', '#7fa8c8', '#e8f4ff'], w.id, { faint: true }));
    ring(tilt, w.r, [1.6, 2.2], ringTex, homeW, 0.35);
    ticks.push((t) => (body.rotation.y = t * 0.012));
  };

  // ── a wreck field ──
  // a white dwarf, small and hot, and a field of dead hulls drifting round
  // it: three broken shapes, instanced, the whole field turning slowly
  const graveyard = (w) => {
    const g = place(w);
    const c = new THREE.Color(w.color);
    const light = { value: new THREE.Vector3() };
    lightOf.set(w.id, light);
    const dwarf = mesh(new THREE.SphereGeometry(w.r, seg(48, 28), seg(32, 20)), starMaterial(c.clone().multiplyScalar(1.3), 2.7), g);
    const reach = 9;
    facingQuad(w.r * reach, GLOW_FRAG, { uR: { value: w.r }, uColor: { value: c }, uSeed: { value: w.r }, uReach: { value: reach } }, g);
    const field = new THREE.Group();
    g.add(field);
    const metal = own(new THREE.MeshStandardMaterial({ color: '#3a3d45', roughness: 0.95, metalness: 0.35, flatShading: true }));
    // a hull with a cone nose, broken open; a cylinder hull with its end torn; a wing slab on a strut
    const shapes = [
      own(parts([[new THREE.BoxGeometry(1, 0.3, 0.4), [0, 0, 0]], [new THREE.ConeGeometry(0.2, 0.5, 6), [0.75, 0, 0], [0, 0, -PI / 2]], [new THREE.BoxGeometry(0.3, 0.12, 0.6), [-0.3, 0.2, 0]]])),
      own(parts([[new THREE.CylinderGeometry(0.2, 0.24, 1.2, 8), [0, 0, 0], [0, 0, PI / 2]], [new THREE.ConeGeometry(0.26, 0.4, 5), [-0.7, 0.05, 0], [0, 0, PI / 2]], [new THREE.BoxGeometry(0.5, 0.05, 0.9), [0.1, 0, 0]]])),
      own(parts([[new THREE.BoxGeometry(1, 0.05, 0.6), [0, 0, 0]], [new THREE.BoxGeometry(0.08, 0.5, 0.08), [-0.4, 0.2, 0]], [new THREE.BoxGeometry(0.4, 0.25, 0.3), [0.3, 0.1, 0.1]]])),
    ];
    const rand = rng(`${w.id}-hulls`);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const at = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const per = small ? 14 : 20;
    for (const geo of shapes) {
      const im = new THREE.InstancedMesh(geo, metal, per);
      for (let i = 0; i < per; i++) {
        const r = w.r * 2.5 + Math.sqrt(rand()) * (w.field - w.r * 2.5);
        const a = rand() * TAU;
        at.set(cos(a) * r, (rand() - 0.5) * 50, sin(a) * r);
        const size = 3 + rand() * 6;
        sc.set(size, size, size);
        q.setFromEuler(e.set(rand() * TAU, rand() * TAU, rand() * TAU));
        im.setMatrixAt(i, m4.compose(at, q, sc));
      }
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere();
      field.add(im);
    }
    ticks.push((t) => {
      dwarf.rotation.y = t * 0.02;
      field.rotation.y = t * 0.0025;
    });
  };

  for (const w of WONDERS) {
    if (w.kind === 'gas-giant' || w.kind === 'ice-giant') giant(w);
    else if (w.kind === 'star') sun(w);
    else if (w.kind === 'black-hole') blackHole(w);
    else if (w.kind === 'nebula') nebula(w);
    else if (w.kind === 'citadel') citadel(w);
    else if (w.kind === 'pulsar') pulsar(w);
    else if (w.kind === 'binary') binary(w);
    else if (w.kind === 'rogue') rogue(w);
    else if (w.kind === 'graveyard') graveyard(w);
  }

  // ── names ──
  const named = WONDERS.map((w) => ({ w, name: w.name, sub: SUBTITLE[w.id] ?? w.kind.replace('-', ' '), color: w.color ?? w.colors?.[0] ?? '#9fb0d0' }));
  const labelTex = own(labelAtlas(named));
  const labelGeo = new THREE.InstancedBufferGeometry();
  {
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    labelGeo.index = quad.index;
    labelGeo.setAttribute('position', quad.attributes.position);
    labelGeo.setAttribute('uv', quad.attributes.uv);
  }
  const lift = (w) => {
    if (w.kind === 'nebula') return w.r * 0.55;
    if (w.kind === 'black-hole') return w.r * 3.0;
    if (w.kind === 'star') return w.r * 1.7;
    if (w.kind === 'pulsar') return w.r * 14;
    if (w.kind === 'binary') return w.r * 2.2;
    if (w.kind === 'graveyard') return w.field * 0.6;
    if (w.ring) return w.r * 1.45;
    return w.r * 1.4 + 2;
  };
  labelGeo.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(named.flatMap(({ w }) => [w.at[0], w.at[1] + lift(w), w.at[2]])), 3));
  labelGeo.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(named.map((_, i) => i)), 1));
  const alphaAttr = new THREE.InstancedBufferAttribute(new Float32Array(named.length), 1);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  labelGeo.setAttribute('aAlpha', alphaAttr);
  labelGeo.instanceCount = named.length;
  const labelMesh = mesh(labelGeo, shader(LABEL_VERT, LABEL_FRAG, { uMap: { value: labelTex }, uSize: { value: LABEL_H }, uRatio: { value: LABEL_W / LABEL_RH }, uRows: { value: named.length } }, { transparent: true, depthWrite: false }), group, 10);
  labelMesh.name = 'deep-labels';
  labelMesh.frustumCulled = false;
  const shown = named.map(() => 0);

  // ── the far galaxies, riding with the camera ──
  const sky = new THREE.Group();
  sky.name = 'deep-galaxies';
  group.add(sky);
  {
    const rand = rng('far-galaxies');
    const turns = rng('far-galaxies-turning'); // (its own, so each galaxy's roll is as it was)
    const list = [
      // [azimuth, elevation (degrees), size (units at SKY_FAR), squash, cell, tint, brightness]
      [35, 22, 190, 0.42, 0, [1, 0.95, 0.9], 0.55],
      [140, -18, 120, 0.85, 1, [0.85, 0.9, 1], 0.45],
      [205, 34, 150, 1, 2, [1, 0.92, 0.85], 0.5],
      [262, 8, 210, 0.3, 0, [0.9, 0.92, 1], 0.4],
      [318, -30, 90, 1, 3, [1, 0.95, 0.85], 0.55],
      [95, 48, 80, 0.6, 1, [1, 0.85, 0.9], 0.4],
      [175, -42, 70, 1, 3, [0.95, 0.95, 1], 0.45],
      [10, -12, 60, 0.25, 0, [1, 0.9, 0.8], 0.35],
    ];
    const pos = [];
    const uv = [];
    const col = [];
    const spins = [];
    const idx = [];
    const d = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    list.forEach(([az, el, size, squash, cell, tint, b], i) => {
      const A = THREE.MathUtils.degToRad(az);
      const E = THREE.MathUtils.degToRad(el);
      d.set(cos(E) * cos(A), sin(E), cos(E) * sin(A));
      right.crossVectors(d, new THREE.Vector3(0, 1, 0)).normalize();
      up.crossVectors(right, d).normalize();
      const roll = rand() * TAU;
      const r2 = right.clone().multiplyScalar(cos(roll)).addScaledVector(up, sin(roll));
      const u2 = up.clone().multiplyScalar(cos(roll)).addScaledVector(right, -sin(roll));
      const hw = (size * SKY_SIZE) / 2;
      const hh = ((size * SKY_SIZE) / 2) * squash;
      const cu = (cell % 2) * 0.5;
      const cv = cell < 2 ? 0.5 : 0;
      // each turning in its plane, its own way, a few minutes a turn (SKY_FRAG)
      const spin = (0.008 + turns() * 0.014) * (turns() < 0.5 ? -1 : 1);
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].forEach(([sx, sy]) => {
        const p = d.clone().multiplyScalar(SKY_FAR).addScaledVector(r2, sx * hw).addScaledVector(u2, sy * hh);
        pos.push(p.x, p.y, p.z);
        uv.push(cu + (sx > 0 ? 0.5 : 0), cv + (sy > 0 ? 0.5 : 0));
        col.push(tint[0] * b, tint[1] * b, tint[2] * b);
        spins.push(cu + 0.25, cv + 0.25, spin);
      });
      const o = i * 4;
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('aSpin', new THREE.Float32BufferAttribute(spins, 3));
    geo.setIndex(idx);
    const m = mesh(geo, shader(SKY_VERT, SKY_FRAG, { uMap: { value: own(galaxyAtlas(seg(1024, 512))) } }, { ...additive, side: THREE.DoubleSide }), sky, -5);
    m.frustumCulled = false;
  }

  // ── drifting streams of rock between the wonders ──
  const debris = new THREE.Group();
  debris.name = 'deep-debris';
  group.add(debris);
  const debrisField = { rocks: debrisRocks({ small }), hide: () => {}, show: () => {} };
  {
    const rock = new THREE.IcosahedronGeometry(1, 1);
    {
      const p = rock.attributes.position;
      const vv = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        vv.fromBufferAttribute(p, i);
        const kk = 1 + 0.16 * sin(vv.x * 3.1 + 1.3) * cos(vv.y * 2.7) + 0.12 * sin(vv.z * 4.3 + vv.x * 2);
        vv.multiplyScalar(kk).multiply(new THREE.Vector3(1, 0.72, 0.86));
        p.setXYZ(i, vv.x, vv.y, vv.z);
      }
      rock.computeVertexNormals();
    }
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0.02, flatShading: true, envMapIntensity: 0.25 });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
uniform float uTime;
float dh(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
mat3 tumble(float id) {
  vec3 ax = normalize(vec3(dh(id) - 0.5, dh(id + 1.7) - 0.5, dh(id + 3.1) - 0.5) + vec3(0.0, 0.001, 0.0));
  float a = uTime * (0.04 + 0.25 * dh(id + 5.3)) + dh(id + 7.9) * 6.2832;
  float c = cos(a);
  float s = sin(a);
  float k = 1.0 - c;
  return mat3(c + ax.x * ax.x * k, ax.y * ax.x * k + ax.z * s, ax.z * ax.x * k - ax.y * s,
              ax.x * ax.y * k - ax.z * s, c + ax.y * ax.y * k, ax.z * ax.y * k + ax.x * s,
              ax.x * ax.z * k + ax.y * s, ax.y * ax.z * k - ax.x * s, c + ax.z * ax.z * k);
}`,
        )
        .replace('#include <beginnormal_vertex>', 'mat3 tumbleM = tumble(float(gl_InstanceID));\nvec3 objectNormal = tumbleM * vec3(normal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = tumbleM * vec3(position);');
    };
    mat.customProgramCacheKey = () => 'deep-debris';
    // (pitted stone, as the belt is, on high and mid: lib/three/rock)
    rockHook(mat, { tier });
    const list = debrisField.rocks;
    const im = new THREE.InstancedMesh(own(rock), own(mat), list.length);
    const mm = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const p = new THREE.Vector3();
    const sc = new THREE.Vector3();
    const c = new THREE.Color();
    const place = (i, gone = false) => {
      const o = list[i];
      q.setFromEuler(e.set(o.rx, o.ry, o.rz));
      im.setMatrixAt(i, mm.compose(p.set(o.x, o.y, o.z), q, gone ? sc.setScalar(0) : sc.set(o.sx, o.sy, o.sz)));
      im.instanceMatrix.needsUpdate = true;
    };
    list.forEach((o, i) => {
      place(i);
      im.setColorAt(i, c.set(DEBRIS_TONES[o.tone]).multiplyScalar(o.tint));
    });
    debrisField.hide = (i) => list[i] && place(i, true);
    debrisField.show = (i) => list[i] && place(i);
    im.computeBoundingSphere();
    debris.add(im);
    ticks.push((t) => {
      const d = DEBRIS_DRIFT(t);
      debris.position.set(d.x, d.y, d.z);
    });
  }

  // ── each frame ──
  const tmp = new THREE.Vector3();
  let lastT = null;
  return {
    group,
    nebulae, // (the map's nebula renderer: the Expanse's nebulae are handed to it too)
    // the suns' places again in the draw, which is round the camera
    // (relative.js): the step the world moved by taken off, or the worlds
    // are lit from wherever the camera is rather than from their sun
    atDraw(shift) {
      homeW.value.setFromMatrixPosition(group.matrixWorld).sub(shift);
      for (const [id, light] of lightOf) light.value.copy(wonderGroups[id].position).applyMatrix4(group.matrixWorld).sub(shift);
    },
    debris: debrisField, // (the streams' rocks, for the ship to hit: rockHits.js)
    // (`names` false: the wonders' names fade, the way in through a planet's
    // air being under a sky of its own; or a test, by wonder id, of whose
    // name may show: the scene's, a name only where you look)
    update(t, camera, cam, { names = true, plasmaTime = t } = {}) {
      const dt = lastT === null ? 1 : Math.min(0.1, Math.max(0, t - lastT));
      lastT = t;
      uTime.value = t;
      uPlasmaTime.value = plasmaTime;
      group.updateWorldMatrix(true, false);
      homeW.value.setFromMatrixPosition(group.matrixWorld);
      for (const [id, light] of lightOf) light.value.copy(wonderGroups[id].position).applyMatrix4(group.matrixWorld);
      for (const tick of ticks) tick(t, dt, cam);
      nebulae.update(camera, t);
      if (cam) {
        sky.position.copy(cam);
        // names: out of the home system, and well clear of the wonder
        const out = hypot(cam.x, cam.z) > DEEP.system;
        named.forEach(({ w }, i) => {
          const may = typeof names === 'function' ? names(w.id) : names;
          const want = may && out && tmp.set(...w.at).distanceTo(cam) > reachOf(w) * 1.5 ? 1 : 0;
          shown[i] += (want - shown[i]) * Math.min(1, dt * 2.5);
          if (Math.abs(shown[i] - want) < 0.002) shown[i] = want;
          alphaAttr.array[i] = shown[i];
        });
        alphaAttr.needsUpdate = true;
      }
    },
    // a wonder's own group (the Citadel's, for its siege: citadelSiege.js)
    groupOf(id) {
      return wonderGroups[id] ?? null;
    },
    // where the black hole is (map space) and its shadow's radius, for the
    // post's bending of the light round it
    lens() {
      return lensAt;
    },
    dispose() {
      nebulae.dispose();
      for (const f of fleets) f.dispose();
      group.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
      });
      for (const x of owned) x.dispose();
      owned.length = 0;
      group.clear();
    },
  };
}
