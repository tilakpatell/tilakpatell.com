// A jump's ship, and a crossing's traffic, in the one picture
// (lib/three/picture.js; docs/superpowers/HANDOFF-one-picture.md): drawn
// through the film at the one exposure, lit by one key that casts a real
// shadow, and in the shade by nothing but the light round it, a dome drawn
// as it shows, turned into the light that photographs as that. Out in
// space (`space`): no ground under it and no air.
//
// What lights it:
//   - in hyperspace's tunnel, the tunnel: its walls round it (tunnel.js's
//     colours, as they show: an ultramarine body, its lit facets and its
//     ribbons, darker behind) and, ahead, the violet glow round its small
//     white heart, which is the key: the light the ship is flying into;
//   - through a great portal, the map's star (rideShip.js's mapLights, the
//     key) and the dark of space, the portal's light ahead in its colour.
//
//   tunnelAt(dir, look), portalAt(dir, rim) → [r, g, b]: the dome's colour toward `dir`
//   tunnelDome(look), portalDome(rim) → a basic material, its picture those colours all round
//     (`rim` [r, g, b], the portal's), for the picture's own sphere
//   ridePicture({ renderer, scene, sun, crossing, rim, tier, span }) → lib/three/picture.js's
//     joinPicture handle, joined in space, `sun` the key (its direction from its place toward its
//     target is where the light comes from); `crossing` a crossing's name (its dome the portal's,
//     in `rim`), else the tunnel's
//   heartFlicker(clock) → the heart's light now, of its whole, 0.7 … 1

import * as THREE from 'three';
import { joinPicture } from '../../lib/three/picture';
import { device } from '../../lib/device';
import { TUNNEL_LOOK } from './tunnel';
import { sideOf } from './crossing';

// A dome's colours, a direction at a time (down the tunnel is −z, as the
// camera looks: `a` is the cosine off it), drawn into a picture laid over
// the picture's own sphere (lib/three/picture.js draws a dome on a sphere of
// its own, its poles on y): a basic material, no shader of its own.
const smooth = (e0, e1, x) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];

export function tunnelAt([x, y, z], look = TUNNEL_LOOK) {
  const a = -z;
  const round6 = 0.5 + 0.5 * Math.sin(6 * Math.atan2(y, x));
  const wall = mix(look.mid, look.azure, 0.25 + 0.35 * round6);
  let c = mix(look.deep, wall, smooth(-0.9, 0.2, a));
  c = mix(c, look.violet, smooth(0.82, 0.96, a));
  return mix(c, look.core, smooth(0.975, 0.997, a));
}

// (scene.js's SPACE, the deep blue-black behind the stars)
const SPACE = [3 / 255, 7 / 255, 18 / 255];
export const portalAt = ([, , z], rim = [1, 1, 1]) => {
  const k = 0.85 * smooth(0.78, 0.97, -z);
  return [SPACE[0] + rim[0] * k, SPACE[1] + rim[1] * k, SPACE[2] + rim[2] * k];
};

// (three's SphereGeometry: u round from −x toward +z at the equator, v up from the −y pole)
// (a texel 1.4° across: the heart's light is a few degrees, and the cube it's drawn into is 32 to 256 a face)
const W = 256;
const H = 128;
// (made once a look, and kept: a jump starts on them)
const made = new Map();
function texelsOf(key, at) {
  if (made.has(key)) return made.get(key);
  const data = new Uint16Array(W * H * 4);
  for (let r = 0; r < H; r++) {
    const theta = (1 - (r + 0.5) / H) * Math.PI;
    for (let c = 0; c < W; c++) {
      const phi = ((c + 0.5) / W) * 2 * Math.PI;
      const rgb = at([-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)]);
      const i = (r * W + c) * 4;
      for (let k = 0; k < 3; k++) data[i + k] = THREE.DataUtils.toHalfFloat(rgb[k]);
      data[i + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }
  made.set(key, data);
  return data;
}
export function domeOf(key, at) {
  const map = new THREE.DataTexture(texelsOf(key, at), W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, depthWrite: false, toneMapped: false });
  const dispose = material.dispose.bind(material);
  material.dispose = () => {
    map.dispose();
    dispose();
  };
  return material;
}

export const tunnelDome = (look = TUNNEL_LOOK) => domeOf(`tunnel:${JSON.stringify(look)}`, (d) => tunnelAt(d, look));
export const portalDome = (rim = [1, 1, 1]) => domeOf(`portal:${rim.join(',')}`, (d) => portalAt(d, rim));

// the heart's flicker (rideShip.js's rim had it), laid on the key after the picture sets its level
export const heartFlicker = (clock) => 0.85 + 0.15 * Math.sin(clock * 11) * Math.sin(clock * 6.3 + 1);

// The walls lighting the ship as they pass: two lights that take turns, half a
// pass apart, each a bright billow going by on its own side of the tube. Its
// light comes from ahead as it nears, from abeam at its brightest and from
// behind as it goes, and is nothing at either end, so no pass pops on or off.
// `share` is of the key's level (rideShip.js lays it on), `period` seconds a
// pass (the walls' own speed past the ship, by eye), `sweep` radians either
// side of abeam. (The lights are always there: a light more or less is
// another shader.)
export const WALL_PASS = Object.freeze({ period: 0.85, share: 0.55, sweep: 1.2 });

const hash01 = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// → { dir: [x, y, z], toward the light, a unit long; level: 0 … 1 }; `i` 0 or 1, the light
export function wallPass(clock, i = 0, pass = WALL_PASS) {
  const at = clock / pass.period + (i ? 0.5 : 0);
  const n = Math.floor(at);
  const u = at - n;
  const seed = n * 2 + (i ? 1 : 0);
  const round = hash01(seed) * Math.PI * 2;
  const theta = pass.sweep * (2 * u - 1);
  const across = Math.cos(theta);
  const s = Math.sin(Math.PI * u);
  return { dir: [Math.cos(round) * across, Math.sin(round) * across, Math.sin(theta)], level: (0.45 + 0.55 * hash01(seed + 0.5)) * s * s };
}

const TIER = { low: 'low', mid: 'mid', high: 'high', ultra: 'ultra' };

export function ridePicture({ renderer, scene, sun, crossing = null, rim = null, tier = TIER[device().detail] ?? 'high', span = null }) {
  const material = crossing && sideOf(crossing) !== 'starwars' ? portalDome(rim ?? [1, 1, 1]) : tunnelDome(TUNNEL_LOOK);
  const at = sun.target?.position ?? new THREE.Vector3();
  const sunDir = sun.position.clone().sub(at).normalize();
  const picture = joinPicture({ renderer, scene, tier, sun, sunDir, dome: { material, drawn: 'picture' }, space: true, span });
  const dispose = picture.dispose;
  return Object.assign(picture, {
    dispose() {
      dispose();
      material.dispose();
    },
  });
}
