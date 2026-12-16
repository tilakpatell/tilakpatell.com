// The planet's ground drawn with three.js's node renderer (WebGPURenderer and
// TSL, WebGL2 where WebGPU is missing: one code path; the DECISION, #3001
// 7777557305): the chunks the selection picks, made in workers, each a mesh
// placed at its centre less the eye
// (docs/superpowers/specs/2026-12-16-astra-planet-engine-design.md, section 2).
//
// The host keeps its camera at the origin (rotation only) and the planet's
// frame unrotated: a chunk's `position` is `centre − eye`, made in float64
// (three's matrices are float64 in JavaScript and become float32 only on
// upload, after the subtraction), so the GPU never sees a planet-sized number
// (./origin.js). One physically based node material serves every chunk at
// every level: its positionNode morphs each vertex toward its target by its
// distance from the eye (./chunk.js's morphK, the same formula), its normal
// morphs with it, and the level's range and the chunk's tile origin are
// uniforms read from each mesh as it is drawn.
//
// What the lanes plug into (`extend(material, nodes)`; design, section 7):
//   nodes.morph: the morph factor k (vertex stage); nodes.position: the morphed vertex, relative to its chunk;
//   nodes.tilePosition: the planet-anchored place for the ground's grain, metres, wrapped at TILE (a varying:
//     the chunk's tileOrigin + the morphed vertex, exact to microns; the ground layers' `tile`);
//   nodes.up: the radial up at the chunk; nodes.normal: the morphed geometric normal, planet frame (a varying).
//   three's positionView is the fragment's place, camera-relative, in metres.
//
//   createGround({ world, profile, elevate, makeWorker, workers, tau, maxResident, maxInFlight, uploads, material, extend })
//     → { group, material, nodes, update({ eye, camera, heightPx }), groundAt(dir), stats(), dispose() }
//     world: ./astraWorld.js's (the main thread's, for collision); profile and elevate: what each worker
//     makes its own from; camera: the host's, at the origin; heightPx: the drawing buffer's height
//   gridIndex() → the triangles of a chunk's (N+1)² grid, each cell cut (X, Y) to (X+1, Y+1), as ./lattice.js's,
//     then its skirt's walls
//   groundNodes(material) → the nodes above, with the morph set on the material

import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardNodeMaterial, Vector3 } from 'three/webgpu';
import { attribute, clamp, length, mix, modelWorldMatrix, normalGeometry, normalize, positionLocal, transformNormalToView, uniform, varying, vec4 } from 'three/tsl';
import { RIM, VERTS, rimAt } from './chunk.js';
import { groundAt as latticeGround } from './lattice.js';
import { MU, frustumPlanes, lensK, ranges, select } from './select.js';
import { createStream } from './stream.js';

export function gridIndex() {
  const out = new Uint16Array(((VERTS - 1) * (VERTS - 1) + RIM) * 6);
  let o = 0;
  for (let y = 0; y < VERTS - 1; y++) for (let x = 0; x < VERTS - 1; x++) {
    const a = y * VERTS + x, b = a + 1, c = a + VERTS + 1, d = a + VERTS;
    out[o++] = a; out[o++] = b; out[o++] = c;
    out[o++] = a; out[o++] = c; out[o++] = d;
  }
  // the skirt: a wall from each rim edge down to its skirt vertices, facing out of the chunk
  const rim = (k) => { const [x, y] = rimAt(k % RIM); return y * VERTS + x; };
  const skirt = (k) => VERTS * VERTS + (k % RIM);
  for (let k = 0; k < RIM; k++) {
    out[o++] = rim(k); out[o++] = skirt(k + 1); out[o++] = rim(k + 1);
    out[o++] = rim(k); out[o++] = skirt(k); out[o++] = skirt(k + 1);
  }
  return out;
}

// level 0 never morphs: an infinite range, held finite for the GPU
const FAR = 1e30;

export function groundNodes(material) {
  const range = uniform(FAR).onObjectUpdate(({ object }) => object.userData.range ?? FAR);
  const tileOrigin = uniform(new Vector3()).onObjectUpdate(({ object }) => object.userData.tileOrigin);
  const up = uniform(new Vector3(0, 1, 0)).onObjectUpdate(({ object }) => object.userData.up);
  const mu = uniform(MU);
  const target = attribute('morphTarget', 'vec3');
  const targetNormal = attribute('morphNormal', 'vec3');
  // k as morphK makes it: from the distance to the target (the eye at the origin), over the range's last (1 − mu)
  const k = clamp(length(modelWorldMatrix.mul(vec4(target, 1)).xyz).sub(mu.mul(range)).div(mu.oneMinus().mul(range)), 0, 1);
  const position = mix(positionLocal, target, k);
  const normal = varying(normalize(mix(normalGeometry, targetNormal, k)));
  material.positionNode = position;
  material.normalNode = normalize(transformNormalToView(normal));
  return { morph: k, position, tilePosition: varying(tileOrigin.add(position)), up, normal, range, mu };
}

export function createGround({
  world, profile, elevate, makeWorker, workers = 4, tau = 1, maxResident = 3000, maxInFlight = 12, uploads = 24,
  material = new MeshStandardNodeMaterial({ color: 0x8a7f72, roughness: 0.9, metalness: 0 }), extend = null,
}) {
  const group = new Group();
  group.name = 'astra-planet-ground';
  const stream = createStream({ R: world.R, maxResident, maxInFlight });
  const index = new BufferAttribute(gridIndex(), 1);
  const nodes = groundNodes(material);
  extend?.(material, nodes);
  const meshes = new Map(); // key → Mesh
  const arrived = [];
  let r = null, lastK = 0, frameMs = 0, drawnCount = 0;

  const pool = Array.from({ length: workers }, () => {
    const w = makeWorker();
    w.postMessage({ type: 'world', elevate, profile });
    w.onmessage = ({ data }) => arrived.push(data.chunk);
    return w;
  });
  let next = 0;

  const meshOf = (c) => {
    const g = new BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position', new BufferAttribute(c.position, 3));
    g.setAttribute('normal', new BufferAttribute(c.normal, 3));
    g.setAttribute('morphTarget', new BufferAttribute(c.target, 3));
    g.setAttribute('morphNormal', new BufferAttribute(c.targetNormal, 3));
    const mesh = new Mesh(g, material);
    mesh.frustumCulled = false; // culled by the selection, in float64
    mesh.visible = false;
    const l = Math.hypot(...c.centre);
    Object.assign(mesh.userData, { chunk: c, range: FAR, tileOrigin: new Vector3(...c.tileOrigin), up: new Vector3(c.centre[0] / l, c.centre[1] / l, c.centre[2] / l) });
    group.add(mesh);
    return mesh;
  };

  const forward = new Vector3(), upV = new Vector3();

  function update({ eye, camera, heightPx }) {
    const t0 = performance.now();
    const K = lensK(heightPx, camera.fov);
    if (!r || Math.abs(K - lastK) > 1e-6) { r = ranges({ R: world.R, K, tau }); lastK = K; }
    // what came back from the workers, a few uploads a frame
    for (let n = 0; n < uploads && arrived.length; n++) {
      const c = arrived.shift();
      for (const gone of stream.done(c)) {
        const m = meshes.get(gone.key);
        if (m) { group.remove(m); m.geometry.dispose(); meshes.delete(gone.key); }
      }
      meshes.set(c.key, meshOf(c));
    }
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    upV.setFromMatrixColumn(camera.matrixWorld, 1);
    const planes = frustumPlanes(eye, [forward.x, forward.y, forward.z], [upV.x, upV.y, upV.z], camera.fov, camera.aspect);
    stream.begin(eye);
    const drawn = select({ eye, R: world.R, ranges: r, bounds: stream.bounds, planes, horizon: world.R + world.hmin });
    for (const m of meshes.values()) m.visible = false;
    for (const d of drawn) {
      const m = meshes.get(`${d.face}/${d.level}/${d.i}/${d.j}`);
      if (!m) continue;
      const c = m.userData.chunk;
      m.position.set(c.centre[0] - eye[0], c.centre[1] - eye[1], c.centre[2] - eye[2]);
      m.userData.range = Number.isFinite(d.range) ? d.range : FAR;
      m.visible = true;
    }
    drawnCount = drawn.length;
    for (const job of stream.jobs()) pool[next++ % pool.length].postMessage({ type: 'build', ...job });
    frameMs = performance.now() - t0;
  }

  return {
    group,
    material,
    nodes,
    update,
    groundAt: (dir) => latticeGround(world, dir),
    stats: () => ({ drawn: drawnCount, resident: stream.resident(), inFlight: stream.inFlight(), waiting: arrived.length, meshes: meshes.size, frameMs }),
    dispose() {
      for (const w of pool) w.terminate();
      for (const m of meshes.values()) m.geometry.dispose();
      material.dispose();
      meshes.clear();
      group.clear();
    },
  };
}
