// A field of fractured rocks in one draw: a single InstancedMesh of one
// planar-cleaved, Voronoi-cracked polyhedron. Each rock tumbles on the GPU
// (an axis and a speed per instance, about its own middle), so a frame writes
// one number (uTime) and no matrix. Lighting is analytical: Lommel-Seeliger
// regolith, a GGX glint for the metal-bearing ones, fine craters from screen
// derivatives. The mineral tint is the mesh’s instanceColor, which the node
// material multiplies over the whole lit colour.
//
// The per-instance numbers share one interleaved buffer, which keeps the draw
// inside WebGPU’s eight vertex buffers.

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { Fn, abs, attribute, cameraPosition, cos, cross, dFdx, dFdy, dot, float, max, mix, modelNormalMatrix, normalLocal, normalize, positionGeometry, positionLocal, positionWorld, sign, sin, uniform, varyingProperty, vec3 } from 'three/tsl';
import { applyUniforms, toColor, toDirection, valueNoiseNode } from './hapkeMoonNode.js';

export const ASTEROID_MINERALS = Object.freeze({
  silicate: { color: [0.16, 0.13, 0.10], roughness: [0.78, 0.94], metalness: [0, 0.08], share: 0.45 },
  carbonaceous: { color: [0.04, 0.036, 0.034], roughness: [0.88, 0.98], metalness: [0, 0.02], share: 0.35 },
  metallic: { color: [0.22, 0.20, 0.18], roughness: [0.28, 0.52], metalness: [0.72, 0.96], share: 0.12 },
  icy: { color: [0.26, 0.31, 0.38], roughness: [0.22, 0.45], metalness: [0, 0.04], share: 0.08 },
});

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── CPU twins of the shading and the tumble ──

/** Lommel-Seeliger, scaled so a face-on rock lit head-on reads 1. */
export function regolithShade(mu0, mu) {
  if (mu0 <= 0) return 0;
  return (2 * mu0) / (mu0 + Math.max(mu, 1e-4));
}

export function ggxD(nh, roughness) {
  const a2 = Math.max(roughness * roughness, 0.002) ** 2;
  const d = nh * nh * (a2 - 1) + 1;
  return a2 / (Math.PI * d * d);
}

/** Rodrigues’ rotation of a Vector3-like [x, y, z] about a unit axis. */
export function rotateAxisAngle([x, y, z], [ax, ay, az], angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = (ax * x + ay * y + az * z) * (1 - c);
  return [
    x * c + (ay * z - az * y) * s + ax * k,
    y * c + (az * x - ax * z) * s + ay * k,
    z * c + (ax * y - ay * x) * s + az * k,
  ];
}

// ── The rock ──

const unit = (rand) => new THREE.Vector3().setFromSphericalCoords(1, Math.acos(1 - 2 * rand()), rand() * Math.PI * 2);

// the smaller of two, with a rounded corner of width k
const softMin = (a, b, k) => {
  const h = k > 0 ? Math.max(k - Math.abs(a - b), 0) / k : 0;
  return Math.min(a, b) - (h * h * k) / 4;
};

export function fracturedRockGeometry(seed, { detail = 2, planes = 8, bevel = 0.028, squash = [1, 0.72, 0.86] } = {}) {
  const rand = mulberry32(seed);
  const cuts = Array.from({ length: planes }, () => ({ n: unit(rand), d: 0.62 + rand() * 0.3 }));
  const cells = Array.from({ length: 11 }, () => ({ p: unit(rand), lift: (rand() - 0.5) * 0.14 }));

  const radiusAt = (dir) => {
    let r = 1;
    for (const { n, d } of cuts) {
      const along = dir.dot(n);
      if (along > 0.05) r = softMin(r, d / along, bevel);
    }
    // Voronoi: each cell sits proud or sunk, with a crack where two meet
    let near = Infinity;
    let next = Infinity;
    let lift = 0;
    for (const cell of cells) {
      const d = dir.distanceTo(cell.p);
      if (d < near) {
        next = near;
        near = d;
        lift = cell.lift;
      } else if (d < next) next = d;
    }
    const inside = Math.min(1, (next - near) / 0.12);
    return r * (1 + lift * inside - 0.05 * (1 - inside));
  };

  const sphere = new THREE.IcosahedronGeometry(1, Math.max(1, Math.min(3, detail)));
  const source = sphere.getAttribute('position');
  const points = [];
  const dir = new THREE.Vector3();
  for (let i = 0; i < source.count; i++) {
    dir.fromBufferAttribute(source, i).normalize();
    const r = radiusAt(dir);
    points.push(new THREE.Vector3(dir.x * r * squash[0], dir.y * r * squash[1], dir.z * r * squash[2]));
  }
  sphere.dispose();
  return weld(points);
}

// Indexed, with flat facets kept: a corner takes the faces round its point that
// lie within a crease angle of its own face, and corners that agree are one vertex.
function weld(points, crease = Math.cos((22 * Math.PI) / 180)) {
  const key = (v) => `${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)}`;
  const faces = [];
  const around = new Map();
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = [points[i], points[i + 1], points[i + 2]];
    const area = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a));
    const face = { area, n: area.clone().normalize() };
    faces.push(face);
    for (const v of [a, b, c]) {
      const k = key(v);
      if (!around.has(k)) around.set(k, []);
      around.get(k).push(face);
    }
  }

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const seen = new Map();
  faces.forEach((face, f) => {
    const corners = points.slice(f * 3, f * 3 + 3);
    const us = corners.map((v) => Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5);
    // a face over the seam takes the far side of it
    if (Math.max(...us) - Math.min(...us) > 0.5) us.forEach((u, i) => { if (u < 0.5) us[i] = u + 1; });
    corners.forEach((v, i) => {
      const n = new THREE.Vector3();
      for (const other of around.get(key(v))) if (other.n.dot(face.n) >= crease) n.add(other.area);
      n.normalize();
      const t = Math.acos(Math.max(-1, Math.min(1, v.y / v.length()))) / Math.PI;
      const id = `${key(v)}|${key(n)}|${us[i].toFixed(4)}`;
      if (!seen.has(id)) {
        seen.set(id, positions.length / 3);
        positions.push(v.x, v.y, v.z);
        normals.push(n.x, n.y, n.z);
        uvs.push(us[i], 1 - t);
      }
      indices.push(seen.get(id));
    });
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

// ── Where the rocks are ──

export function generateAsteroidInstances({ count = 2000, innerRadius = 12, outerRadius = 32, height = 3.5, seed = 42, minScale = 0.08, maxScale = 0.95, power = 4, mineralColors = null } = {}) {
  const rand = mulberry32(seed);
  const matrices = new Float32Array(count * 16);
  const colors = new Float32Array(count * 3);
  const minerals = new Float32Array(count * 3);
  const tumble = new Float32Array(count * 4);
  const seeds = new Float32Array(count);
  const radii = new Float32Array(count);
  const kinds = Object.values(ASTEROID_MINERALS);
  const within = ([from, to]) => from + rand() * (to - from);

  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const size = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const angle = rand() * Math.PI * 2;
    // even over the area of the annulus
    const r = Math.sqrt(innerRadius ** 2 + rand() * (outerRadius ** 2 - innerRadius ** 2));
    position.set(Math.cos(angle) * r, ((rand() + rand() - 1) * height) / 2, Math.sin(angle) * r);
    rotation.setFromAxisAngle(unit(rand), rand() * Math.PI * 2);
    // mostly shards, now and then a boulder
    const scale = minScale + (maxScale - minScale) * rand() ** power;
    size.set(scale * within([0.8, 1.2]), scale * within([0.8, 1.2]), scale * within([0.8, 1.2]));
    matrix.compose(position, rotation, size).toArray(matrices, i * 16);
    radii[i] = Math.max(size.x, size.y, size.z) * 1.15;

    let pick = rand();
    let kind = kinds.length - 1;
    for (let k = 0; k < kinds.length; k++) {
      pick -= kinds[k].share;
      if (pick < 0) {
        kind = k;
        break;
      }
    }
    const mineral = kinds[kind];
    const shade = within([0.75, 1.25]);
    const base = mineralColors?.[Object.keys(ASTEROID_MINERALS)[kind]] ?? mineral.color;
    colors.set(base.map((c) => c * shade), i * 3);
    minerals.set([within(mineral.roughness), within(mineral.metalness), within([0.85, 1.15])], i * 3);

    // small rocks spin faster
    tumble.set([...unit(rand).toArray(), (0.03 + rand() * 0.22) / Math.sqrt(scale + 0.15)], i * 4);
    seeds[i] = rand();
  }
  return { matrices, colors, minerals, tumble, seeds, radii, count };
}

// ── The material ──

export function createAsteroidMaterial({
  sunDir = [1, 0.3, 0.2],
  sunColor = [1, 0.96, 0.9],
  sunIntensity = 3,
  secondarySunDir = [-1, 0.1, -0.3],
  secondarySunColor = [1, 0.6, 0.35],
  secondarySunIntensity = 0,
  ambientColor = [0.04, 0.05, 0.08],
  ambientIntensity = 0.18,
  craterScale = 3.5,
  mineralColors = null,
} = {}) {
  const uniforms = {
    uTime: uniform(0),
    sunDir: uniform(toDirection(sunDir)),
    sunColor: uniform(toColor(sunColor)),
    sunIntensity: uniform(sunIntensity),
    secondarySunDir: uniform(toDirection(secondarySunDir)),
    secondarySunColor: uniform(toColor(secondarySunColor)),
    secondarySunIntensity: uniform(secondarySunIntensity),
    ambientColor: uniform(toColor(ambientColor)),
    ambientIntensity: uniform(ambientIntensity),
    craterScale: uniform(craterScale),
  };

  const vNormal = varyingProperty('vec3', 'vRockNormal');
  const material = new MeshBasicNodeMaterial();

  // positionLocal and normalLocal are already placed by the instance matrix:
  // turn both about the rock’s own middle
  material.positionNode = Fn(() => {
    const spin = attribute('aTumble', 'vec4');
    const axis = spin.xyz;
    const angle = uniforms.uTime.mul(spin.w);
    const c = cos(angle);
    const s = sin(angle);
    const turn = (v) => v.mul(c).add(cross(axis, v).mul(s)).add(axis.mul(dot(axis, v).mul(c.oneMinus())));
    const middle = attribute('aCenter', 'vec3');
    vNormal.assign(turn(normalLocal));
    return middle.add(turn(positionLocal.sub(middle)));
  })();

  const mineral = attribute('aMineral', 'vec3');
  const roughness = mineral.x;
  const metalness = mineral.y;

  // fine craters in the rock’s own space, so they turn with it
  const q = positionGeometry.mul(uniforms.craterScale).add(attribute('aSeed', 'float').mul(31));
  const h = valueNoiseNode(q).add(valueNoiseNode(q.mul(2.7)).mul(0.5)).mul(0.03);
  const geomN = normalize(modelNormalMatrix.mul(vNormal));
  const dpdx = dFdx(positionWorld);
  const dpdy = dFdy(positionWorld);
  const r1 = cross(dpdy, geomN);
  const r2 = cross(geomN, dpdx);
  const det = dot(dpdx, r1);
  const grad = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(sign(det));
  const N = normalize(geomN.mul(abs(det)).sub(grad));

  const V = normalize(cameraPosition.sub(positionWorld));
  const mu = max(dot(N, V), 1e-4);
  const a = max(roughness.mul(roughness), 0.002);
  const a2 = a.mul(a);
  const sunLight = (dir, color, intensity) => {
    const mu0 = max(dot(N, dir), 0);
    const diffuse = mu0.mul(2).div(mu0.add(mu));
    const nh = max(dot(N, normalize(dir.add(V))), 0);
    const d = nh.mul(nh).mul(a2.sub(1)).add(1);
    const spec = a2.div(d.mul(d).mul(Math.PI)).mul(mix(float(0.04), float(1), metalness)).mul(mu0).mul(0.25);
    return color.mul(intensity).mul(diffuse.mul(metalness.mul(0.7).oneMinus()).mul(0.5).add(spec.min(4)));
  };
  const light = sunLight(uniforms.sunDir, uniforms.sunColor, uniforms.sunIntensity)
    .add(sunLight(uniforms.secondarySunDir, uniforms.secondarySunColor, uniforms.secondarySunIntensity))
    .add(uniforms.ambientColor.mul(uniforms.ambientIntensity));
  material.colorNode = light.mul(mineral.z);

  // each mineral’s linear colour, for the instances this material draws
  const palette = Object.fromEntries(Object.entries(ASTEROID_MINERALS).map(([name, m]) => [name, mineralColors?.[name] ?? m.color]));
  const update = (next = {}) => applyUniforms(uniforms, next);
  return { material, uniforms, palette, update };
}

// ── The field ──

// tumble (4), seed (1), mineral (3), middle (3), in one instanced buffer
function setInstanceAttributes(geometry, data) {
  const stride = 11;
  const array = new Float32Array(data.count * stride);
  for (let i = 0; i < data.count; i++) {
    array.set(data.tumble.subarray(i * 4, i * 4 + 4), i * stride);
    array[i * stride + 4] = data.seeds[i];
    array.set(data.minerals.subarray(i * 3, i * 3 + 3), i * stride + 5);
    array.set(data.matrices.subarray(i * 16 + 12, i * 16 + 15), i * stride + 8);
  }
  const buffer = new THREE.InstancedInterleavedBuffer(array, stride);
  geometry.setAttribute('aTumble', new THREE.InterleavedBufferAttribute(buffer, 4, 0));
  geometry.setAttribute('aSeed', new THREE.InterleavedBufferAttribute(buffer, 1, 4));
  geometry.setAttribute('aMineral', new THREE.InterleavedBufferAttribute(buffer, 3, 5));
  geometry.setAttribute('aCenter', new THREE.InterleavedBufferAttribute(buffer, 3, 8));
}

export function createAsteroidField({ count = 2000, innerRadius = 12, outerRadius = 32, height = 3.5, seed = 42, minScale, maxScale, power, customGeometry = null, ...materialOpts } = {}) {
  const { material, uniforms, palette, update: updateUniforms } = createAsteroidMaterial(materialOpts);
  const data = generateAsteroidInstances({ count, innerRadius, outerRadius, height, seed, minScale, maxScale, power, mineralColors: palette });
  // a copy, so the caller’s geometry never carries this field’s attributes
  const geometry = customGeometry ? customGeometry.clone() : fracturedRockGeometry(seed);
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  setInstanceAttributes(geometry, data);

  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.array.set(data.matrices);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(data.colors, 3);
  mesh.computeBoundingSphere();

  const update = (timeSec, next) => {
    uniforms.uTime.value = timeSec;
    if (next) updateUniforms(next);
  };
  const dispose = () => {
    mesh.dispose();
    geometry.dispose();
    material.dispose();
  };
  return { mesh, geometry, material, uniforms, count, drawCalls: 1, update, dispose };
}

export function asteroidStats(field) {
  const { geometry, mesh, count, drawCalls } = field;
  const trianglesPerInstance = (geometry.index ?? geometry.getAttribute('position')).count / 3;
  if (!mesh.boundingSphere) mesh.computeBoundingSphere();
  const { center, radius } = mesh.boundingSphere;
  return { count, drawCalls, trianglesPerInstance, totalTriangles: trianglesPerInstance * count, boundsRadius: center.length() + radius };
}
