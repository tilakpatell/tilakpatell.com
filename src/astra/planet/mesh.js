// The planet's ground drawn with three.js (docs/superpowers/specs/2026-12-16-
// astra-planet-engine-design.md, section 2): the chunks the selection picks,
// made in workers, each a mesh placed at its centre less the eye.
//
// The host keeps its camera at the origin (rotation only) and the planet's
// frame unrotated: a chunk's `position` is `centre − eye`, made in float64
// (three's matrices are float64 in JavaScript and become float32 only on
// upload, after the subtraction), so the GPU never sees a planet-sized number
// (./origin.js). The vertex shader morphs each vertex toward its target by
// its distance from the eye (./chunk.js's morphK, the same formula), with a
// material for each level holding its range; they share one program. The
// material is three's physically based one (roughness, metalness, the
// scene's own lights and environment): the ground-layers lane's surface
// replaces its fragment stage (design, section 3).
//
//   createGround({ world, profile, elevate, makeWorker, workers, tau, maxResident, maxInFlight, uploads, material, extend })
//     → { group, update({ eye, camera, heightPx }), groundAt(dir), levelMaterial(L), stats(), dispose() }
//     world: ./astraWorld.js's (the main thread's, for collision); profile and elevate: what each worker
//     makes its own from; camera: the host's, at the origin; heightPx: the drawing buffer's height;
//     extend(shader): the lanes' own GLSL, put in after the morph (the ground layers' surface, the air's
//     aerial perspective: three's vViewPosition is the fragment's place, camera-relative, in metres)
//   gridIndex() → the triangles of a chunk's (N+1)² grid, each cell cut (X, Y) to (X+1, Y+1), as ./lattice.js's
//   MORPH_VERTEX → the vertex shader's morph (a chunk replacing three's begin and normal chunks)

import { BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { VERTS } from './chunk.js';
import { groundAt as latticeGround } from './lattice.js';
import { MU, frustumPlanes, lensK, ranges, select } from './select.js';
import { createStream } from './stream.js';

export function gridIndex() {
  const out = new Uint16Array((VERTS - 1) * (VERTS - 1) * 6);
  let o = 0;
  for (let y = 0; y < VERTS - 1; y++) for (let x = 0; x < VERTS - 1; x++) {
    const a = y * VERTS + x, b = a + 1, c = a + VERTS + 1, d = a + VERTS;
    out[o++] = a; out[o++] = b; out[o++] = c;
    out[o++] = a; out[o++] = c; out[o++] = d;
  }
  return out;
}

// k as morphK makes it: from the distance to the target, over the level's last (1 − mu) of its range
export const MORPH_VERTEX = /* glsl */ `
  vec3 cdlodTarget = (modelMatrix * vec4(morphTarget, 1.0)).xyz;
  float cdlodK = clamp((length(cdlodTarget) - uMu * uRange) / ((1.0 - uMu) * uRange), 0.0, 1.0);
  vec3 objectNormal = normalize(mix(normal, morphNormal, cdlodK));
  #ifdef USE_TANGENT
    vec3 objectTangent = vec3(tangent.xyz);
  #endif
`;

const BEGIN = /* glsl */ `
  vec3 transformed = mix(position, morphTarget, cdlodK);
  #ifdef USE_ALPHAHASH
    vPosition = vec3(position);
  #endif
`;

function levelMaterial(base, range, extend) {
  const m = base.clone();
  // level 0 never morphs: an infinite range, held finite for the GPU
  m.userData.uRange = { value: Number.isFinite(range) ? range : 1e30 };
  m.userData.uMu = { value: MU };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uRange = m.userData.uRange;
    shader.uniforms.uMu = m.userData.uMu;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 morphTarget;\nattribute vec3 morphNormal;\nuniform float uRange;\nuniform float uMu;')
      .replace('#include <beginnormal_vertex>', MORPH_VERTEX)
      .replace('#include <begin_vertex>', BEGIN);
    extend?.(shader);
  };
  m.customProgramCacheKey = () => 'astra-planet-cdlod';
  return m;
}

export function createGround({
  world, profile, elevate, makeWorker, workers = 4, tau = 1, maxResident = 3000, maxInFlight = 12, uploads = 24,
  material = new MeshStandardMaterial({ color: 0x8a7f72, roughness: 0.9, metalness: 0 }), extend = null,
}) {
  const group = new Group();
  group.name = 'astra-planet-ground';
  const stream = createStream({ R: world.R, maxResident, maxInFlight });
  const index = new BufferAttribute(gridIndex(), 1);
  const meshes = new Map(); // key → Mesh
  const arrived = [];
  let materials = null, lastK = 0, frameMs = 0, drawnCount = 0;

  const pool = Array.from({ length: workers }, () => {
    const w = makeWorker();
    w.postMessage({ type: 'world', elevate, profile });
    w.onmessage = ({ data }) => arrived.push(data.chunk);
    return { w, busy: 0 };
  });
  let next = 0;

  const meshOf = (c) => {
    const g = new BufferGeometry();
    g.setIndex(index);
    g.setAttribute('position', new BufferAttribute(c.position, 3));
    g.setAttribute('normal', new BufferAttribute(c.normal, 3));
    g.setAttribute('morphTarget', new BufferAttribute(c.target, 3));
    g.setAttribute('morphNormal', new BufferAttribute(c.targetNormal, 3));
    const mesh = new Mesh(g, materials[c.level]);
    mesh.frustumCulled = false; // culled by the selection, in float64
    mesh.matrixAutoUpdate = true;
    mesh.visible = false;
    mesh.userData.chunk = c;
    group.add(mesh);
    return mesh;
  };

  const forward = new Vector3(), up = new Vector3();

  function update({ eye, camera, heightPx }) {
    const t0 = performance.now();
    const K = lensK(heightPx, camera.fov);
    if (!materials || Math.abs(K - lastK) > 1e-6) {
      const r = ranges({ R: world.R, K, tau });
      if (!materials) materials = Array.from(r, (range) => levelMaterial(material, range, extend));
      else materials.forEach((m, L) => { m.userData.uRange.value = Number.isFinite(r[L]) ? r[L] : 1e30; });
      materials.ranges = r;
      lastK = K;
    }
    // what came back from the workers, a few uploads a frame
    for (let n = 0; n < uploads && arrived.length; n++) {
      const c = arrived.shift();
      for (const gone of stream.done(c)) {
        const m = meshes.get(gone.key);
        if (m) { group.remove(m); m.geometry.dispose(); meshes.delete(gone.key); }
      }
      meshes.set(c.key, meshOf(c));
      const p = pool.find((q) => q.busy > 0);
      if (p) p.busy--;
    }
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const planes = frustumPlanes(eye, [forward.x, forward.y, forward.z], [up.x, up.y, up.z], camera.fov, camera.aspect);
    stream.begin(eye);
    const drawn = select({ eye, R: world.R, ranges: materials.ranges, bounds: stream.bounds, planes, horizon: world.R + world.hmin });
    for (const m of meshes.values()) m.visible = false;
    for (const d of drawn) {
      const m = meshes.get(`${d.face}/${d.level}/${d.i}/${d.j}`);
      if (!m) continue;
      const c = m.userData.chunk;
      m.position.set(c.centre[0] - eye[0], c.centre[1] - eye[1], c.centre[2] - eye[2]);
      m.visible = true;
    }
    drawnCount = drawn.length;
    for (const job of stream.jobs()) {
      const p = pool[next++ % pool.length];
      p.busy++;
      p.w.postMessage({ type: 'build', ...job });
    }
    frameMs = performance.now() - t0;
  }

  return {
    group,
    update,
    groundAt: (dir) => latticeGround(world, dir),
    levelMaterial: (L) => materials?.[L] ?? null,
    stats: () => ({ drawn: drawnCount, resident: stream.resident(), inFlight: stream.inFlight(), waiting: arrived.length, meshes: meshes.size, frameMs }),
    dispose() {
      for (const p of pool) p.w.terminate();
      for (const m of meshes.values()) m.geometry.dispose();
      materials?.forEach((m) => m.dispose());
      meshes.clear();
      group.clear();
    },
  };
}
