// Steam off the engine (the design’s §4.2, beat one): puffs on the GPU, each
// on its own life from one of a few vents: the chimney’s slow plume leaning
// back down the train, the safety valves’ feather, the drain cocks blowing
// across the platform by the cylinders, and the bank that rolls out from
// under the carriages. A puff is a card turned to the eye, but it is shaded
// as a ball of vapour (lighter over, darker under, a noise eating its edge)
// and it takes the light it drifts through: the moon’s cold from above, a
// lamp’s warmth as it passes one, the carriages’ windows low down. Nothing
// is allocated or uploaded after it is made; the count is the tier’s.
//
//   createSteam({ vents, lamps: { x0, pitch, y, z }, tier }) → { mesh, dispose() }
//     vents: [{ at: [x, y, z], v: [x, y, z], spread, lift, life: [s, s], size: [m, m], dense, share, along }]
//       v: the way it leaves, m/s; lift: how it rises (m/s², the heat); share: of the puffs; along: m of x it starts over

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { abs, attribute, cameraProjectionMatrix, float, fract, length, mix, modelViewMatrix, positionGeometry, smoothstep, texture, time, uv, vec2, vec3, vec4 } from 'three/tsl';

const COUNT = { low: 30, mid: 80, high: 130, ultra: 170 };

// The noise that eats a puff’s edge, made once here and read once a pixel: three octaves of a value noise
// that tiles, 0…1 about its middle. (It was a fractal noise worked out at every pixel of every puff, three
// octaves of it: the steam’s cards are large and many deep, and in a software renderer that alone was a
// tenth of the station’s frame; read from a picture it is the same cloud, sliding instead of boiling.)
export function noiseTile(size = 64, { octaves = 3, seed = 9 } = {}) {
  const data = new Float32Array(size * size);
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  let amp = 1;
  let sum = 0;
  for (let o = 0, cells = 4; o < octaves; o++, cells *= 2, amp *= 0.5) {
    const lattice = Array.from({ length: cells * cells }, rnd);
    const at = (x, y) => lattice[(y % cells) * cells + (x % cells)];
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cells;
        const fy = (y / size) * cells;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const u = (fx - x0) ** 2 * (3 - 2 * (fx - x0));
        const v = (fy - y0) ** 2 * (3 - 2 * (fy - y0));
        const a = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * u;
        const b = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * u;
        data[y * size + x] += (a + (b - a) * v) * amp;
      }
    sum += amp;
  }
  // (a sum of octaves crowds toward 0.5 about as the fractal noise did: its spread is left as it comes)
  const out = new Uint8Array(size * size);
  for (let i = 0; i < data.length; i++) out[i] = Math.round(Math.min(1, Math.max(0, data[i] / sum)) * 255);
  return out;
}

export function createSteam({ vents, lamps, tier = 'high', seed = 5 }) {
  const n = COUNT[tier] ?? 100;
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const from = new Float32Array(n * 3);
  const vel = new Float32Array(n * 3);
  const life = new Float32Array(n * 4); // phase, 1 / seconds, lift, density
  const size = new Float32Array(n * 2);
  const total = vents.reduce((a, v) => a + (v.share ?? 1), 0);
  let i = 0;
  vents.forEach((v, vi) => {
    const count = vi === vents.length - 1 ? n - i : Math.round((n * (v.share ?? 1)) / total);
    for (let k = 0; k < count && i < n; k++, i++) {
      const sp = v.spread ?? 0.3;
      from.set([v.at[0] + (rnd() - 0.5) * (v.along ?? 0), v.at[1], v.at[2] + (rnd() - 0.5) * 0.1], i * 3);
      vel.set([v.v[0] + (rnd() - 0.5) * sp, v.v[1] + (rnd() - 0.5) * sp * 0.6, v.v[2] + (rnd() - 0.5) * sp], i * 3);
      life.set([rnd(), 1 / (v.life[0] + rnd() * (v.life[1] - v.life[0])), v.lift ?? 0.2, (v.dense ?? 0.2) * (0.8 + rnd() * 0.4)], i * 4);
      size.set([v.size[0] * (0.8 + rnd() * 0.4), v.size[1] * (0.8 + rnd() * 0.4)], i * 2);
    }
  });
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 3));
  geo.setAttribute('aVel', new THREE.InstancedBufferAttribute(vel, 3));
  geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(life, 4));
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 2));
  const mat = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  mat.userData.noHouse = true;
  const tile = new THREE.DataTexture(noiseTile(), 64, 64, THREE.RedFormat, THREE.UnsignedByteType);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = tile.minFilter = THREE.LinearFilter;
  tile.needsUpdate = true;
  const aFrom = attribute('aFrom', 'vec3');
  const aVel = attribute('aVel', 'vec3');
  const aLife = attribute('aLife', 'vec4');
  const aSize = attribute('aSize', 'vec2');
  const k = fract(time.mul(aLife.y).add(aLife.x)); // 0…1 through its life
  const age = k.div(aLife.y); // s
  // it leaves fast and slows (the air’s drag), rises on its heat, and leans down the train on the night’s air
  const drag = float(1).sub(k.mul(0.45));
  const centre = aFrom.add(aVel.mul(age).mul(drag)).add(vec3(age.mul(age).mul(-0.035), age.mul(age).mul(aLife.z).mul(0.5), age.mul(age).mul(0.012)));
  const sz = mix(aSize.x, aSize.y, k.pow(0.7));
  const mv = modelViewMatrix.mul(vec4(centre, 1));
  mat.vertexNode = cameraProjectionMatrix.mul(mv.add(vec4(positionGeometry.xy.mul(sz), 0, 0)));
  // the puff: a soft ball, its edge eaten by a noise that drifts with its age
  const p = uv().sub(0.5).mul(2);
  const r = length(p);
  // (each puff its own patch of the tile, drifting across it as it ages)
  const cloud = texture(tile, p.mul(0.35).add(vec2(aLife.x.mul(7.31), aLife.x.mul(3.17).add(k.mul(0.3))))).r;
  const body = smoothstep(1, 0.25, r.add(cloud.mul(0.45)));
  const fade = smoothstep(0, 0.08, k).mul(smoothstep(1, 0.45, k));
  // its light: the moon’s on its top, the nearest lamp’s as it drifts by, the windows’ along the train’s foot
  const along = abs(fract(centre.x.sub(lamps.x0).div(lamps.pitch).add(0.5)).sub(0.5)).mul(lamps.pitch);
  const d = length(vec3(along, centre.y.sub(lamps.y), centre.z.sub(lamps.z)));
  const lamp = float(1).div(d.mul(d).mul(0.05).add(1));
  const sill = smoothstep(3.2, 0.4, centre.y).mul(smoothstep(lamps.x1, lamps.x1 - 4, centre.x)).mul(0.5);
  const top = p.y.mul(0.5).add(0.5);
  const cold = vec3(0.1, 0.12, 0.18).mul(mix(float(0.45), float(1.15), top));
  const warm = vec3(1.0, 0.62, 0.3).mul(lamp.mul(0.75).add(sill)).mul(mix(float(1.1), float(0.6), top));
  mat.colorNode = cold.add(warm).mul(cloud.mul(0.5).add(0.75));
  mat.opacityNode = body.mul(fade).mul(aLife.w);
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  const ident = new THREE.Matrix4();
  for (let j = 0; j < n; j++) mesh.setMatrixAt(j, ident);
  mesh.frustumCulled = false;
  mesh.renderOrder = 9;
  mesh.name = 'arrival:steam';
  return {
    mesh,
    count: n,
    dispose() {
      geo.dispose();
      mat.dispose();
      tile.dispose();
      mesh.dispose?.();
    },
  };
}
