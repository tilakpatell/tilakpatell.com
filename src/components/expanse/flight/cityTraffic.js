// A city's air traffic: lanes of lights streaming between the towers, as far as the eye goes. Each lane runs
// along a street of the city's lot grid at its own height, one way; a vehicle is a point of light, warm white
// coming and red going, spaced unevenly and moving at the lane's speed. Nothing is simulated: a vehicle's place
// is its phase along the lane and the clock, wrapped round the ship, so the lanes never end; a few thousand
// points are placed a frame, in one draw, with three's own points material (nothing here is a shader, so it
// draws the same on either renderer). The lights are true HDR (the film chain's bloom takes them) and fade into
// the city's haze with distance.
//
//   LANE → the numbers (the reach each way, the spacing, speeds, a light's size in pixels: a far vehicle is a dot)
//   lanesOf({ heights, seed, each }) → [{ axis (0 along x, 1 along z), sign, k (streets from the ship's), y, speed }]
//   placeTraffic(out, lanes, rides, { ship, eye, t, grid, gain }) → the points' places and colours written
//   createCityTraffic(root, { grid, heights, seed, tier }) → { mesh, lanes, update(ship, t, eye?), dispose() }

import * as THREE from 'three';

export const LANE = Object.freeze({ reach: 4200, gap: 46, each: { low: 5, mid: 8, high: 12, ultra: 16 }, speed: [70, 150], size: 2.4, haze: 3600 });

const rnd = (seed) => {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x9e3779b9), ((s ^ (s >>> 13)) >>> 0) / 4294967296);
};

// the lanes: for each height a few streets each way, alternating direction, none twice on one street and height
export function lanesOf({ heights, seed = 1, each = 8 }) {
  const r = rnd(seed);
  const out = [];
  for (const y of heights)
    for (let i = 0; i < each; i++) {
      const axis = i % 2;
      const k = Math.floor(i / 2) - Math.floor(each / 4);
      out.push({ axis, sign: (i + Math.round(y)) % 4 < 2 ? 1 : -1, k: k * 2 + (axis ? 1 : 0), y: y + (r() - 0.5) * 24, speed: LANE.speed[0] + r() * (LANE.speed[1] - LANE.speed[0]) });
    }
  return out;
}

const COMING = [1.0, 0.9, 0.72];
const GOING = [1.0, 0.16, 0.07];

// every vehicle's place and colour at a moment: `rides` holds each one's lane, phase 0…1, its own speed's share
// and its own height's offset; `eye` is where it is seen from (the ship, when none is given)
export function placeTraffic({ positions, colours }, lanes, rides, { ship, eye = ship, t, grid, gain }) {
  const span = LANE.reach * 2;
  for (let i = 0, n = rides.length / 4; i < n; i++) {
    const l = lanes[rides[i * 4]];
    const along0 = l.axis ? ship.z : ship.x;
    const across0 = l.axis ? ship.x : ship.z;
    // (the street this lane keeps to: the ship's own, snapped to the grid, and so many over)
    const across = (Math.floor(across0 / grid + 0.5) + l.k) * grid;
    const raw = rides[i * 4 + 1] * span + l.sign * l.speed * rides[i * 4 + 2] * t - along0 + LANE.reach;
    const s = (((raw % span) + span) % span) - LANE.reach;
    const x = l.axis ? across : along0 + s, z = l.axis ? along0 + s : across, y = l.y + rides[i * 4 + 3];
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    const dx = x - eye.x, dy = y - (eye.y ?? 0), dz = z - eye.z;
    const d = Math.hypot(dx, dy, dz);
    // (coming, its lamps; going, its tail: by which way it runs against the way it is looked at)
    const tone = (l.axis ? dz : dx) * l.sign < 0 ? COMING : GOING;
    // (into the haze with distance, and out at the lane's ends, so none pops in or out)
    const edge = Math.min(1, (LANE.reach - Math.abs(s)) / (LANE.reach * 0.18));
    const k = gain * Math.exp(-d / LANE.haze) * Math.max(0, edge);
    colours[i * 3] = tone[0] * k;
    colours[i * 3 + 1] = tone[1] * k;
    colours[i * 3 + 2] = tone[2] * k;
  }
}

// a soft round light for a point (none where there is no canvas: a point is then a square)
function glowMap() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  if (!g) return null;
  const fill = g.createRadialGradient(16, 16, 1, 16, 16, 16);
  fill.addColorStop(0, 'rgba(255,255,255,1)');
  fill.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  fill.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

export function createCityTraffic(root, { grid, heights, seed = 1, tier = 'mid', gain = 2.6 }) {
  const lanes = lanesOf({ heights, seed, each: LANE.each[tier] ?? LANE.each.mid });
  const per = Math.floor((LANE.reach * 2) / LANE.gap);
  const n = lanes.length * per;
  const rides = new Float32Array(n * 4);
  const r = rnd(seed ^ 0x51ed270b);
  let i = 0;
  // (uneven: a gap here, a knot there, never a ruled line of dots)
  for (let l = 0; l < lanes.length; l++) for (let k = 0; k < per; k++, i++) rides.set([l, (k + r() * 0.9) / per, 0.92 + r() * 0.16, (r() - 0.5) * 6], i * 4);
  const positions = new Float32Array(n * 3);
  const colours = new Float32Array(n * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3).setUsage(THREE.DynamicDrawUsage));
  const map = glowMap();
  const material = new THREE.PointsMaterial({ size: LANE.size, sizeAttenuation: false, vertexColors: true, map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const mesh = new THREE.Points(geometry, material);
  mesh.name = 'flight-city-traffic';
  // (its points are wherever the ship is: never culled by a box that is not theirs)
  mesh.frustumCulled = false;
  root.add(mesh);
  return {
    mesh,
    lanes,
    update(ship, t, eye) {
      placeTraffic({ positions, colours }, lanes, rides, { ship, eye, t, grid, gain });
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
    dispose() {
      root.remove(mesh);
      geometry.dispose();
      material.dispose();
      map?.dispose();
    },
  };
}
