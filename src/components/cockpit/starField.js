// The stars outside the Falcon’s and the X-wing’s glass, as numbers, for
// ./space.js and its node twin alike: where each is, how big a point and
// what colour and light it has; and how much of the jump’s streaking stars
// shows at a throttle.
//
// The sky has about three times as many stars at each magnitude fainter
// (10^0.5), so a star’s magnitude is drawn from that, down to MAG_MOST, and
// its light is 10^0.4 a magnitude brighter. Nearly all of them are the
// faintest, a pinprick of a pixel; a bright few are bigger and burn. Their
// light on screen goes as its square root (the eye, and the grade after it,
// would make the bright ones blinding and the faint ones nothing), held to
// LIGHT_MOST.
//
//   starField(random, { count, radius, band }) → { pos, size, col }: random
//     a seeded source (the caller’s kit’s `rng`, GLSL’s or the nodes’)
//   magnitudeOf(u): a magnitude for u in 0…1 (the sky’s count above)
//   stirOf(throttle): how much of the streaking stars shows, 0 at rest
//     (sat, they were a ring of dots round the way ahead)

import * as THREE from 'three';

export const MAG_MOST = 6.5;
export const LIGHT_MOST = 3.2;
const STEP = Math.pow(10, 0.5);

export const magnitudeOf = (u) => Math.log10(1 + u * (Math.pow(STEP, MAG_MOST) - 1)) / 0.5;

// the light of a star `mag` magnitudes on the scale, the faintest 1
export const fluxOf = (mag) => Math.pow(10, 0.4 * (MAG_MOST - mag));

export function starField(r, { count = 5200, radius = 1800, band = [0.3, 1, 0.25] } = {}) {
  const c = new THREE.Color();
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const col = new Float32Array(count * 3);
  const bl = Math.hypot(...band);
  const [bx, by, bz] = band.map((x) => x / bl);
  for (let i = 0; i < count; i++) {
    // more stars near the band (the galaxy’s plane)
    let x;
    let y;
    let z;
    let l;
    do {
      x = r() * 2 - 1;
      y = r() * 2 - 1;
      z = r() * 2 - 1;
      l = x * x + y * y + z * z;
    } while (l > 1 || l < 0.01);
    l = Math.sqrt(l);
    x /= l;
    y /= l;
    z /= l;
    if (r() < 0.45) {
      const k = (x * bx + y * by + z * bz) * (0.6 + r() * 0.4);
      x -= bx * k;
      y -= by * k;
      z -= bz * k;
      l = Math.hypot(x, y, z);
      x /= l;
      y /= l;
      z /= l;
    }
    pos.set([x * radius * 0.9, y * radius * 0.9, z * radius * 0.9], i * 3);
    const f = fluxOf(magnitudeOf(r()));
    // a pixel for the faint, up to four for the brightest
    size[i] = 0.9 + 0.32 * Math.log2(f) + r() * 0.3;
    // mostly white, some blue, some warm; the faint less coloured
    const k = r();
    const sat = (k < 0.4 ? 0.55 : 0.12) * Math.min(1, 0.4 + 0.15 * Math.log2(f));
    c.setHSL(k < 0.25 ? 0.6 : k < 0.4 ? 0.08 : 0.13, sat, 0.78 + r() * 0.2);
    const b = Math.min(LIGHT_MOST, 0.42 + 0.2 * Math.sqrt(f));
    col.set([c.r * b, c.g * b, c.b * b], i * 3);
  }
  return { pos, size, col };
}

export const stirOf = (throttle) => {
  const x = Math.min(1, Math.max(0, throttle / 0.06));
  return x * x * (3 - 2 * x);
};
