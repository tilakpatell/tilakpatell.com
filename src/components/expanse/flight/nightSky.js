// The night over an authored world met at night (planetTables.js's `night`, Coruscant's): its stars and its other
// moons, hung on the sky's dome so they turn and move with it. Under a city's glow the stars are few and thin out
// toward the horizon; the moons are pale discs with a soft edge. Points with three's own material, one draw each
// (no shader: the dome's own is held string for string).
//
//   NIGHT_SKY → the numbers
//   starsOf({ count, seed }) → { positions, colours }: unit directions over the horizon, each star's own light
//   createNightSky({ radius, tier, seed, moons }) → Group, to add to the dome (dispose() frees it)

import * as THREE from 'three';

export const NIGHT_SKY = Object.freeze({ stars: { low: 500, mid: 900, high: 1600, ultra: 2600 }, floor: 0.04, moon: 13 });

const rnd = (seed) => {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
};

export function starsOf({ count, seed = 1 }) {
  const r = rnd(seed);
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // (even over the sky's upper half, none under the city's own horizon)
    const y = NIGHT_SKY.floor + r() * (1 - NIGHT_SKY.floor), a = r() * Math.PI * 2, h = Math.sqrt(1 - y * y);
    positions.set([Math.cos(a) * h, y, Math.sin(a) * h], i * 3);
    // (most faint, a few bright; washed out low down, where the city lights the air)
    const light = (0.05 + 1.1 * r() ** 7) * Math.min(1, y / 0.35);
    const warm = r();
    colours.set([light * (0.85 + 0.15 * warm), light * 0.92, light * (1 - 0.2 * warm)], i * 3);
  }
  return { positions, colours };
}

const sunDir = ({ az, el }) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];

function disc() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (!g) return null;
  const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, 'rgba(255,255,255,1)');
  fill.addColorStop(0.72, 'rgba(255,255,255,1)');
  fill.addColorStop(0.86, 'rgba(255,255,255,0.25)');
  fill.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createNightSky({ radius, tier = 'mid', seed = 1, moons = [] }) {
  const group = new THREE.Group();
  group.name = 'flight-night-sky';
  const made = [];
  const points = ({ positions, colours }, material) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions.map((v) => v * radius), 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    const p = new THREE.Points(geometry, material);
    p.frustumCulled = false;
    group.add(p);
    made.push(geometry, material);
    return p;
  };
  const common = { vertexColors: true, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false };
  points(starsOf({ count: NIGHT_SKY.stars[tier] ?? NIGHT_SKY.stars.mid, seed }), new THREE.PointsMaterial({ ...common, size: 1.6 })).name = 'flight-night-stars';
  if (moons.length) {
    const map = disc();
    if (map) made.push(map);
    const positions = new Float32Array(moons.flatMap(sunDir));
    const colours = new Float32Array(moons.flatMap((m) => new THREE.Color(m.color).toArray().map((v) => v * (m.light ?? 1))));
    points({ positions, colours }, new THREE.PointsMaterial({ ...common, size: NIGHT_SKY.moon, map })).name = 'flight-night-moons';
  }
  group.dispose = () => made.forEach((m) => m.dispose());
  return group;
}
