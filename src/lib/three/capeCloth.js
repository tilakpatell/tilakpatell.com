// A figure's cape as cloth. The 2017 game simulates its heroes' capes; what
// reaches the site is the cape's mesh skinned to the whole body, the legs
// and feet among it, so with nothing to hang it Darth Vader's was a stiff
// tent between his feet. Here the cape's corners are the particles of a
// cloth (cloth.js) run in the world, in metres: sewn to him at the collar
// and shoulders (capeRig.js's pins, from the skin), free below, kept off his
// trunk, arms and legs and off the floor (capeRig.js's limbs, from his
// joints each frame), so it trails when he walks, swings out when he turns
// and settles when he stops.
//
// The cape stays the mesh it was: the same SkinnedMesh in the figure's tree,
// its name, its material slot (crewPaint.js and crewSurface.js swap that by
// the material's name, before or after this, and again on a cut) and its
// shadow. Only its geometry is the cloth's own copy. A corner sewn fast keeps
// its place and its skin there, so the renderer skins it as ever, on the
// pose it draws, however late that pose was laid. Every other corner is
// bound whole to one bone (the anchor: the upper spine) and each frame is
// written where that bone's skinning will put it back where the cloth has
// it; the normals are made from the cloth each frame, smooth across a seam.
//
// A cut swapped on (walrus.js's swapBody) takes the old mesh off the figure:
// the next step finds the new cape (by its node's name, which swapBody
// leaves on it) and hangs a new cloth on that, already settled.
//
//   capeMeshOf(model) → the cape's SkinnedMesh, or null
//   capeOf(model, { level, metre }) → null (no cape: any other figure), or {
//     step(dt, { up, moving }): once the frame's pose is laid and the figure
//       placed (up: the way up, a Vector3; moving: whether he is walking or
//       turning this frame, by which the cape learns what ground he is on)
//     reset(): seated on the body again at the next step
//     dispose(): the mesh as it came
//     late: set by a caller that poses the body after its figure's `after`
//       (a lit blade's arms and chest), which then calls step itself
//     mesh, cloth, map, unit: what it is hung on, for tests and measuring
//   }
//   level: lib/detail's (every level simulates; a lower one takes longer
//   steps and goes through the constraints fewer times); metre: how long a
//   metre is where the model stands (its parent's units)

import * as THREE from 'three';
import { createCloth, normalsOf, topology, weld } from './cloth.js';
import { CAPE_BONES, LIMB_MOST, capeColliders, pinShares, pinWeights } from './capeRig.js';
import { loadNedoWeights } from './nedoCloth.js';

export const CAPE_LEVELS = {
  low: { step: 1 / 60, iterations: 3, nedoIterations: 1, most: 4, settle: 24, selfCollision: true },
  mid: { step: 1 / 90, iterations: 4, nedoIterations: 2, most: 5, settle: 36, selfCollision: true },
  high: { step: 1 / 120, iterations: 5, nedoIterations: 3, most: 8, settle: 40, selfCollision: true },
  ultra: { step: 1 / 120, iterations: 8, nedoIterations: 4, most: 8, settle: 40, selfCollision: true },
};

const GRAVITY = 9.81;
const RESIZED = 1.25; // how much bigger or smaller he must stand before he is measured again
const CAPE = /cape_mesh$/i;
const isCape = (o) => o.isSkinnedMesh && (CAPE.test(o.name) || CAPE.test(o.parent?.name ?? '') || CAPE.test(o.userData?.node ?? ''));

export function capeMeshOf(model) {
  let found = null;
  model?.traverse?.((o) => {
    if (!found && isCape(o) && o.geometry?.attributes?.skinIndex && o.skeleton) found = o;
  });
  return found;
}

// how much a matrix scales lengths (the cube root of what it does to a volume)
const scaleOf = (e) => Math.cbrt(Math.abs(e[0] * (e[5] * e[10] - e[6] * e[9]) - e[4] * (e[1] * e[10] - e[2] * e[9]) + e[8] * (e[1] * e[6] - e[2] * e[5])));

const _m = new THREE.Matrix4();
const _pre = new THREE.Matrix4();

// The cape's mesh made ready: its corners welded into particles, its pins,
// and a geometry of its own in which a sewn corner keeps its skin and every
// other is the anchor's alone.
function bind(mesh) {
  const from = mesh.geometry;
  const pos = from.attributes.position;
  const n = pos.count;
  const bones = mesh.skeleton.bones;
  const rest = new Float32Array(n * 3);
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  const si = from.attributes.skinIndex;
  const sw = from.attributes.skinWeight;
  for (let v = 0; v < n; v++) {
    rest[v * 3] = pos.getX(v);
    rest[v * 3 + 1] = pos.getY(v);
    rest[v * 3 + 2] = pos.getZ(v);
    for (let c = 0; c < 4; c++) {
      skinIndex[v * 4 + c] = si.getComponent(v, c);
      skinWeight[v * 4 + c] = sw.getComponent(v, c);
    }
  }
  const index = from.index ? Array.from(from.index.array) : Array.from({ length: n }, (_, i) => i);
  const welded = weld(rest);
  const topo = topology(index, welded.map);
  const shares = pinShares(bones.map((b) => b.name), skinIndex, skinWeight, n);
  const share = new Float32Array(welded.count);
  for (let i = 0; i < welded.count; i++) share[i] = shares[welded.first[i]];
  const pins = pinWeights(share, topo.edges);
  // the anchor: the upper spine, or failing that whichever bone holds most of the cape
  let anchor = ['Spine2', 'Spine1', 'Spine'].map((name) => bones.findIndex((b) => b.name === name)).find((i) => i >= 0) ?? -1;
  if (anchor < 0) {
    const held = new Float32Array(bones.length);
    for (let k = 0; k < n * 4; k++) held[skinIndex[k]] += skinWeight[k];
    anchor = held.indexOf(Math.max(...held));
  }
  // the bones a particle's own corner is skinned to (the targets are read from these alone)
  const used = [...new Set([anchor, ...Array.from(welded.first).flatMap((v) => [0, 1, 2, 3].filter((c) => skinWeight[v * 4 + c] > 0).map((c) => skinIndex[v * 4 + c]))])];
  const slot = new Int32Array(bones.length).fill(-1);
  used.forEach((b, k) => (slot[b] = k));

  const geometry = new THREE.BufferGeometry();
  geometry.name = from.name;
  const position = new THREE.BufferAttribute(Float32Array.from(rest), 3);
  const normal = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  const ownIndex = new Uint16Array(n * 4);
  const ownWeight = new Float32Array(n * 4);
  for (let v = 0; v < n; v++) {
    if (pins[welded.map[v]] >= 1) {
      for (let c = 0; c < 4; c++) {
        ownIndex[v * 4 + c] = skinIndex[v * 4 + c];
        ownWeight[v * 4 + c] = skinWeight[v * 4 + c];
      }
    } else {
      ownIndex[v * 4] = anchor;
      ownWeight[v * 4] = 1;
    }
  }
  position.setUsage(THREE.DynamicDrawUsage);
  normal.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(ownIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(ownWeight, 4));
  // (everything else the mesh came with, as its own copy: freed with this
  // geometry, the one the cache shares between every figure of the kind is not)
  for (const [name, a] of Object.entries(from.attributes)) {
    if (geometry.attributes[name]) continue;
    const copy = new THREE.BufferAttribute(new a.array.constructor(a.count * a.itemSize), a.itemSize, a.normalized);
    for (let v = 0; v < a.count; v++) for (let c = 0; c < a.itemSize; c++) copy.array[v * a.itemSize + c] = a.isInterleavedBufferAttribute ? a.data.array[v * a.data.stride + a.offset + c] : a.array[v * a.itemSize + c];
    geometry.setAttribute(name, copy);
  }
  if (from.index) geometry.setIndex(new THREE.BufferAttribute(from.index.array.slice(), 1));
  for (const g of from.groups) geometry.addGroup(g.start, g.count, g.materialIndex);
  // (its bounds don't follow the cloth: three times the cape at rest, and the mesh is never culled)
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius *= 3;
  geometry.boundingBox = new THREE.Box3().setFromCenterAndSize(geometry.boundingSphere.center, new THREE.Vector3().setScalar(geometry.boundingSphere.radius * 2));
  geometry.userData = { ...from.userData, cloth: true };
  delete geometry.userData.shared;

  return { mesh, from, geometry, position, normal, n, rest, skinIndex, skinWeight, welded, topo, pins, anchor, used, slot, cloth: null, size: 0 };
}

// The cloth itself, its lengths in metres: the cape at rest as the anchor
// bone holds it (the same shape whatever the pose), by how big that bone
// stands beside a metre (`size`). Run once on the spot as it is made, on
// nothing, so the first frame it is seen in is not the one the engine first
// meets its loops in.
function weave(b, size, options) {
  const { welded, rest, anchor, topo, pins } = b;
  const inv = _m.multiplyMatrices(b.mesh.skeleton.boneInverses[anchor], b.mesh.bindMatrix).elements;
  const positions = new Float64Array(welded.count * 3);
  for (let i = 0; i < welded.count; i++) {
    const v = welded.first[i] * 3;
    for (let c = 0; c < 3; c++) positions[i * 3 + c] = (inv[c] * rest[v] + inv[4 + c] * rest[v + 1] + inv[8 + c] * rest[v + 2] + inv[12 + c]) * size;
  }
  b.size = size;
  b.cloth = createCloth({ positions, ...topo, pins }, options);
  b.cloth.step(0, { targets: positions, capsules: WARM, floor: [0, 1, 0, -1e3] });
  b.cloth.reset();
}
// (a limb through the middle of where the cape is made, for that first run)
const WARM = Float64Array.from([0, -1, 0, 0, 1, 0, 0.1]);
// how big the cape's anchor bone stands beside a metre where the model is: no parent's size is in it
function sizeOf(b, model, metre) {
  const within = model.parent ? scaleOf(model.parent.matrixWorld.elements) : 1;
  return within > 0 ? scaleOf(b.mesh.skeleton.bones[b.anchor].matrixWorld.elements) / (metre * within) : 0;
}

export function capeOf(model, { level = 'high', metre = 1, nedoWeights = null } = {}) {
  let mesh = capeMeshOf(model);
  if (!mesh) return null;
  if (!nedoWeights && typeof location === 'object' && /^https?:/.test(location?.protocol ?? '')) loadNedoWeights();
  const base = CAPE_LEVELS[level] ?? CAPE_LEVELS.high;
  const options = nedoWeights ? { ...base, nedoWeights } : base;
  // The cape made ready here, as the figure loads, where a pause is not
  // seen; put on the mesh at the first step, once the figure stands
  // somewhere (one never stepped is drawn as it came).
  let ready = bind(mesh);
  model.updateMatrixWorld(true);
  weave(ready, sizeOf(ready, model, metre) || 1, options);
  let b = null;
  let idle = false;
  let wait = 0;
  const joints = new Map(); // a joint's name → [its bone, where it is, in metres]
  const limbs = new Float64Array(LIMB_MOST * 7);
  const gravity = [0, -GRAVITY, 0];
  const floor = [0, 1, 0, 0];
  const up = [0, 1, 0];
  const around = { up, out: limbs, into: {} };
  const input = { targets: null, capsules: limbs, capsuleCount: 0, floor: null, gravity };
  const at = (name) => joints.get(name)?.[1] ?? null;
  let unit = 0;

  // ── The ground he walks on ──
  // The cloth is run in the world, so his walking and turning are felt; but
  // the world he walks on may itself be going somewhere (the universe map's
  // planets go round their sun and take the ground with them), and that the
  // cape must not feel. Nothing says which of his ancestors is which, so it
  // is learnt: told each frame whether he is moving (`moving`), the cape
  // takes for his holder the innermost ancestor seen to move or turn in a
  // frame he was, and for the ground that holder's parent, and carries the
  // cloth with the ground. Until he has first moved, the ground is whatever
  // he stands in: he is still on it. A caller that never says (`moving`
  // undefined) gets the plain world.
  let told = false;
  let holder = null;
  const chain = []; // his ancestors, the nearest first
  const seen = []; // each one as last looked at: its own place and turn, and where it stood in the world
  const lift = new Float64Array(12);
  function groundOf(moving) {
    if (moving === undefined && !told) return -1;
    told = true;
    let n = 0;
    for (let o = model.parent; o && !o.isScene; o = o.parent, n++) {
      if (chain[n] === o) continue;
      chain[n] = o;
      seen[n] = null;
    }
    chain.length = seen.length = n;
    let first = -1;
    for (let i = 0; i < n; i++) {
      const { position: p, quaternion: q } = chain[i];
      const s = seen[i];
      if (!s) {
        seen[i] = { own: [p.x, p.y, p.z, q.x, q.y, q.z, q.w], world: new THREE.Matrix4(), known: false };
        continue;
      }
      const own = s.own;
      if (own[0] === p.x && own[1] === p.y && own[2] === p.z && own[3] === q.x && own[4] === q.y && own[5] === q.z && own[6] === q.w) continue;
      own[0] = p.x;
      own[1] = p.y;
      own[2] = p.z;
      own[3] = q.x;
      own[4] = q.y;
      own[5] = q.z;
      own[6] = q.w;
      if (first < 0) first = i;
    }
    let depth = holder ? chain.indexOf(holder) : -1;
    if (depth < 0) holder = null;
    if (moving && first >= 0 && (!holder || first < depth)) {
      holder = chain[first];
      depth = first;
    }
    // (the holder's parent, which is the next of the chain or the scene itself: the world)
    const g = holder ? depth + 1 : 0;
    return g < n ? g : -1;
  }
  // the cloth taken along by however far the ground (the chain's g) has gone since the last frame
  function carry(cloth, g) {
    const s = g >= 0 ? seen[g] : null;
    if (s?.known && !chain[g].matrixWorld.equals(s.world)) {
      const e = _m.copy(s.world).invert().premultiply(chain[g].matrixWorld).elements;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) lift[r * 4 + c] = e[c * 4 + r];
        lift[r * 4 + 3] = e[12 + r] / unit;
      }
      cloth.carry(lift);
    }
    // (every ancestor's place kept, not the ground's alone: which of them is the ground may be learnt next frame)
    for (let i = 0; i < chain.length; i++) {
      seen[i].world.copy(chain[i].matrixWorld);
      seen[i].known = true;
    }
  }

  function unbind() {
    if (!b) return;
    if (b.mesh.geometry === b.geometry) b.mesh.geometry = b.from;
    b.geometry.dispose();
    b = null;
  }

  function hang() {
    b = ready?.mesh === mesh ? ready : bind(mesh);
    if (ready && ready !== b) ready.geometry.dispose();
    ready = null;
    mesh.geometry = b.geometry;
    mesh.frustumCulled = false;
    const count = b.welded.count;
    b.skins = new Float64Array(b.used.length * 12); // each used bone's skinning, 12 a bone (its rows)
    b.targets = new Float64Array(count * 3);
    b.drawn = new Float64Array(count * 3);
    b.normals = new Float64Array(count * 3);
    b.turns = new Float64Array(count * 9); // each sewn particle's own skinning, its turn alone
    joints.clear();
    const named = new Map(mesh.skeleton.bones.map((bone) => [bone.name, bone]));
    for (const name of CAPE_BONES) {
      const bone = named.get(name) ?? model.getObjectByName(name);
      if (bone) joints.set(name, [bone, [0, 0, 0]]);
    }
  }

  function step(dt, frame = null) {
    if (b && (!b.mesh.parent || b.mesh.geometry !== b.geometry)) {
      // (taken off the figure: a cut was swapped on)
      unbind();
      mesh = null;
    }
    if (!mesh) {
      if (wait-- > 0) return;
      mesh = capeMeshOf(model);
      if (!mesh) {
        wait = 30;
        return;
      }
    }
    if (!mesh.visible || !model.visible) {
      idle = true;
      return;
    }
    if (!b) hang();
    // (the bones as the frame's pose left them: the renderer would only do this later)
    model.updateMatrixWorld(true);
    const bones = b.mesh.skeleton.bones;
    // How long a metre is where he stands now. It is measured once and held:
    // the world is divided by it, so a figure far from the origin whose
    // holder is squashed a little as it lands (footScene's squash) would
    // otherwise seem to leap. Measured again only when he really is another
    // size (put under another holder), and the cloth seated afresh.
    const now = metre * (model.parent ? scaleOf(model.parent.matrixWorld.elements) : 1);
    if (!(now > 0)) return;
    if (now > unit * RESIZED || now < unit / RESIZED) {
      unit = now;
      b.cloth?.reset();
    }
    const size = scaleOf(bones[b.anchor].matrixWorld.elements) / unit;
    if (!b.cloth || size > b.size * RESIZED || size < b.size / RESIZED) weave(b, size, options);
    const cloth = b.cloth;
    if (idle) cloth.reset();
    idle = false;
    carry(cloth, groundOf(frame?.moving));

    const { welded, rest, skinIndex, skinWeight, slot, pins, skins, targets, drawn, normals, turns } = b;
    // each used bone's skinning, as the renderer has it: the mesh's own frame through its bind, the bone's inverse, the bone
    _pre.multiplyMatrices(b.mesh.matrixWorld, b.mesh.bindMatrixInverse);
    for (let k = 0; k < b.used.length; k++) {
      const j = b.used[k];
      const e = _m.multiplyMatrices(bones[j].matrixWorld, b.mesh.skeleton.boneInverses[j]).premultiply(_pre).multiply(b.mesh.bindMatrix).elements;
      // (by rows, the bottom one left out)
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) skins[k * 12 + r * 4 + c] = e[c * 4 + r];
    }
    const { first, map } = welded;
    const count = welded.count;
    for (let i = 0; i < count; i++) {
      const v = first[i];
      const x = rest[v * 3];
      const y = rest[v * 3 + 1];
      const z = rest[v * 3 + 2];
      let tx = 0;
      let ty = 0;
      let tz = 0;
      const sewn = pins[i] >= 1;
      if (sewn) for (let c = 0; c < 9; c++) turns[i * 9 + c] = 0;
      for (let c = 0; c < 4; c++) {
        const w = skinWeight[v * 4 + c];
        if (!(w > 0)) continue;
        const k = slot[skinIndex[v * 4 + c]] * 12;
        tx += w * (skins[k] * x + skins[k + 1] * y + skins[k + 2] * z + skins[k + 3]);
        ty += w * (skins[k + 4] * x + skins[k + 5] * y + skins[k + 6] * z + skins[k + 7]);
        tz += w * (skins[k + 8] * x + skins[k + 9] * y + skins[k + 10] * z + skins[k + 11]);
        if (sewn) for (let r = 0; r < 3; r++) for (let d = 0; d < 3; d++) turns[i * 9 + r * 3 + d] += w * skins[k + r * 4 + d];
      }
      targets[i * 3] = tx / unit;
      targets[i * 3 + 1] = ty / unit;
      targets[i * 3 + 2] = tz / unit;
    }

    for (const [bone, p] of joints.values()) {
      const e = bone.matrixWorld.elements;
      p[0] = e[12] / unit;
      p[1] = e[13] / unit;
      p[2] = e[14] / unit;
    }
    if (frame?.up) {
      const l = Math.hypot(frame.up.x, frame.up.y, frame.up.z) || 1;
      up[0] = frame.up.x / l;
      up[1] = frame.up.y / l;
      up[2] = frame.up.z / l;
    }
    capeColliders(at, around);
    for (let c = 0; c < 3; c++) {
      gravity[c] = -up[c] * GRAVITY;
      floor[c] = up[c];
    }
    const { count: limbCount, floor: ground } = around.into;
    floor[3] = ground ?? 0;
    input.targets = targets;
    input.capsuleCount = limbCount;
    input.floor = ground == null ? null : floor;
    cloth.step(dt, input);

    // back onto the mesh: every corner not sewn fast, where the anchor's skinning will put it back
    cloth.drawn(drawn);
    normalsOf(drawn, b.topo.tris, normals);
    const a = slot[b.anchor] * 12;
    _m.set(skins[a], skins[a + 1], skins[a + 2], skins[a + 3], skins[a + 4], skins[a + 5], skins[a + 6], skins[a + 7], skins[a + 8], skins[a + 9], skins[a + 10], skins[a + 11], 0, 0, 0, 1).invert();
    const e = _m.elements;
    const P = b.position.array;
    const N = b.normal.array;
    for (let v = 0; v < b.n; v++) {
      const i = map[v];
      const nx = normals[i * 3];
      const ny = normals[i * 3 + 1];
      const nz = normals[i * 3 + 2];
      let lx;
      let ly;
      let lz;
      if (pins[i] >= 1) {
        // (a turn's inverse is its transpose, and the length is put right below)
        const t = i * 9;
        lx = turns[t] * nx + turns[t + 3] * ny + turns[t + 6] * nz;
        ly = turns[t + 1] * nx + turns[t + 4] * ny + turns[t + 7] * nz;
        lz = turns[t + 2] * nx + turns[t + 5] * ny + turns[t + 8] * nz;
      } else {
        const x = drawn[i * 3] * unit;
        const y = drawn[i * 3 + 1] * unit;
        const z = drawn[i * 3 + 2] * unit;
        P[v * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
        P[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        P[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        lx = skins[a] * nx + skins[a + 4] * ny + skins[a + 8] * nz;
        ly = skins[a + 1] * nx + skins[a + 5] * ny + skins[a + 9] * nz;
        lz = skins[a + 2] * nx + skins[a + 6] * ny + skins[a + 10] * nz;
      }
      const l = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1;
      N[v * 3] = lx / l;
      N[v * 3 + 1] = ly / l;
      N[v * 3 + 2] = lz / l;
    }
    b.position.needsUpdate = true;
    b.normal.needsUpdate = true;
  }

  return {
    step,
    late: false,
    reset() {
      b?.cloth?.reset();
    },
    dispose() {
      unbind();
      ready?.geometry.dispose();
      ready = null;
      mesh = null;
      wait = Infinity;
    },
    get mesh() {
      return mesh;
    },
    get cloth() {
      return b?.cloth ?? null;
    },
    get map() {
      return b?.welded.map ?? null;
    },
    get unit() {
      return unit;
    },
  };
}
