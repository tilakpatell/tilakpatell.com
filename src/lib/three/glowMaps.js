// The maps a glow or a flash is drawn with: light worked out point by point
// and kept as half floats, so one stretched across half the screen is still
// a smooth falloff. (A gradient painted on a 128 px canvas has 8 bits a
// step: drawn at five times white for the bloom and brought up twenty units
// wide, its steps show as rings and its texels as squares.) White, the
// light in the alpha; a sprite's own colour tints it. No canvas, so a test
// makes them as a browser does.
//
// glowProfile(r) → 0…1: a soft round glow's light `r` (0 its middle, 1 its edge) out. Pure.
// flareProfile(x, y, spokes) → the light of a flash through a lens at (x, y), each −1…1. Pure.
// flareSpokes(n, rand) → the rays of one flash: [{ angle, width, reach, light }]. Pure.
// glowMap({ size }) → a Texture: the soft round glow
// flareMap({ size, rays, seed }) → a Texture: a hard white heart, a long streak
//   across it, a shorter one down it, thin rays of uneven length and a faint ring

import * as THREE from 'three';
import { seeded } from '../seeded';

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const TWO_PI = Math.PI * 2;

// bright in the middle with a long tail, and nothing at all at the edge (a
// glow cut off where its quad ends is a square)
export function glowProfile(r) {
  if (!(r < 1)) return 0;
  const k = 1 - r;
  return (k * k) / (1 + 14 * r * r);
}

export function flareSpokes(n = 14, rand = Math.random) {
  return Array.from({ length: n }, (_, i) => ({
    // (spread round, each off its place: evenly spaced rays are a drawing of a star)
    angle: ((i + 0.15 + rand() * 0.7) / n) * Math.PI * 2,
    width: 0.004 + rand() * 0.008, // half of it, of the map's half-width
    reach: 0.25 + rand() * 0.6, // of the map's half-width
    light: 0.25 + rand() * 0.75,
  }));
}

export function flareProfile(x, y, spokes = []) {
  const r = Math.hypot(x, y);
  if (!(r < 1)) return 0;
  const edge = (1 - r) * (1 - r);
  // the heart: as a lens spreads a point of light, steep and then a long skirt
  const heart = 1 / (1 + (r / 0.022) ** 2) + 0.16 / (1 + (r / 0.09) ** 2);
  // the streaks: one long and thin across, one short down
  const across = (Math.exp(-Math.abs(y) / 0.0045) * (1 - Math.abs(x)) ** 2) / (1 + (x / 0.42) ** 2);
  const down = (Math.exp(-Math.abs(x) / 0.004) * (1 - Math.abs(y)) ** 2 * 0.4) / (1 + (y / 0.1) ** 2);
  // the rays: each thin as a hair where it leaves the heart, gone at its own reach
  let rays = 0;
  if (r > 1e-4) {
    const a = Math.atan2(y, x);
    for (let k = 0; k < spokes.length; k++) {
      const s = spokes[k];
      if (r > s.reach) continue;
      // (a − angle is within −3π…π, so taking 2π off once is the remainder,
      // exactly: the float remainder it was took half a map's time)
      let d = Math.abs(a - s.angle);
      if (d >= TWO_PI) d -= TWO_PI;
      if (d > Math.PI) d = TWO_PI - d;
      // (as wide across at any distance: an angle would fan it out)
      const off = (d * r) / s.width;
      if (off > 6) continue;
      const along = 1 - r / s.reach;
      rays += Math.exp(-off * off) * along * along * s.light * 0.55;
    }
  }
  // and the ring a lens throws round a bright point, barely there
  const ring = Math.exp(-(((r - 0.3) / 0.01) ** 2)) * 0.035;
  return (Math.min(1.5, heart) + across * 0.9 + down + rays + ring) * edge;
}

function lightMap(size, at) {
  const data = new Uint16Array(size * size * 4);
  const one = THREE.DataUtils.toHalfFloat(1);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const o = (j * size + i) * 4;
      data[o] = data[o + 1] = data[o + 2] = one;
      data[o + 3] = THREE.DataUtils.toHalfFloat(at(((i + 0.5) / size) * 2 - 1, ((j + 0.5) / size) * 2 - 1));
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  // (drawn bigger than it is, nearly always: no smaller copies to make)
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

export const glowMap = ({ size = 128 } = {}) => lightMap(size, (x, y) => clamp01(glowProfile(Math.hypot(x, y))));

export function flareMap({ size = 512, rays = 14, seed = 0x51ab } = {}) {
  const spokes = flareSpokes(rays, seeded(seed));
  return lightMap(size, (x, y) => flareProfile(x, y, spokes));
}
