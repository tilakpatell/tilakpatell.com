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

import { noiseTile } from '../../../../lib/noise';

const COUNT = { low: 30, mid: 80, high: 130, ultra: 170 };

// (the noise that eats a puff’s edge is lib/noise.js’s tile, made once and read once a pixel)
export { noiseTile } from '../../../../lib/noise';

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
  // (backlit: the moon behind it silvers the thin rim of each puff, brightest on its upper edge)
  const rim = vec3(0.34, 0.5, 0.9).mul(smoothstep(0.35, 0.92, r).mul(smoothstep(0.05, 0.85, top)).mul(smoothstep(1, 0.7, r.add(cloud.mul(0.3)))).mul(0.55));
  mat.colorNode = cold.add(warm).add(rim).mul(cloud.mul(0.5).add(0.75));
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
