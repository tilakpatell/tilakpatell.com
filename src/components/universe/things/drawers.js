// Lane 4a's things in space drawn near, through lane 2's `drawers` hook
// (expanse/scene/nearThings.js): a drawer a kind, each one InstancedMesh a
// part of the kind's shape (shapes.js), its instances placed by layout.js
// and the shared clock. Nothing is made until a kind is first near; each
// mesh made goes through `prepare` once, as lane 2's own do.
//
// Every entry fades in over the last fifth of its reach (its weight, w): a
// lit part is scaled by w about its own middle, a glowing part dimmed by it,
// so a storm or a herd with no far-layer disc never pops in, and a thing with
// a disc grows in as its disc fades. Each mesh sits at an anchor near what it
// draws (layout.js's anchorOf of its first entry), its instances written from
// there, so a rock millions out keeps its place within a pixel. A herd is
// drawn in its kind's part alone, and its creatures and a swarm's skitters
// where creatures.js has them for the camera near (its moves its speed).
//
// createThingDrawers({ budget, tier }) → { drawers: { [kind]: (group, { prepare }) → { update(entries,
//   camera, t), dispose() } }, drawn() → { [kind]: instances shown }, lens() → the generated black hole
//   nearest the camera (gargantuans.js's) | null, traced(id, take) → its meshes giving way to the trace,
//   holes() → every one drawn near (one list, written afresh) }
//   budget: a thunk giving universe/budget.js's row (thingKinds' counts cap a field's rocks, a
//   debris field's pieces and a herd's or swarm's creatures)
// The gargantuans' meshes are gargantuans.js's, added to the same map.

import * as THREE from 'three';
import { fleetLayout, traitsOf } from '../../expanse/shared/gen';
import { levelWeights } from '../../expanse/shared/levels';
import { anchorOf, beamDirs, blink, cometParts, fieldRocks, herdBodies, rigHaulers, seededRng } from './layout';
import { DRAWN, partsOf } from './shapes';
import { upgradePart } from '../meshyProps';
import { HERD_PARTS, SKITTERS, createLife } from './creatures';
import { GIANT_KINDS, createGiantDrawer } from './gargantuans';
import { createCometDrawer } from './cometDrawer';
import { cometMode } from './cometPhoto';
import { prefersReducedMotion } from '../../../lib/hooks';

const ENTRIES = 24; // (a kind's entries near at once, at most: lane 2's cap is thingsNear, 32 on mid)
const PER = { rocks: null, pieces: null, bodies: null, haulers: 5, ships: 7, sparks: 4, motes: 24, beams: 2, arcs: 3 };
const TAU = 2 * Math.PI;
const frac = (x) => x - Math.floor(x);
const Y = new THREE.Vector3(0, 1, 0);

const weightOf = (e) => {
  if (!(e.share > 0)) return 1;
  return levelWeights(e.d, { reach: e.d / e.share }).full;
};

function perOf(many, budget, row) {
  const k = budget()?.thingKinds ?? {};
  if (many === 'rocks') return k.rocks ?? 96;
  if (many === 'pieces') return k.pieces ?? 32;
  if (many === 'bodies') return Math.min(row?.bodies ?? 8, k.bodies ?? 8);
  if (many === 'motes') return Math.min(24, (k.bodies ?? 8) * 3);
  if (many === 'skitters') return Math.min(SKITTERS, k.bodies ?? 8);
  return PER[many] ?? 1;
}

// what each entry puts in each part: calls put(partName, x, y, z, quaternion, sx, sy, sz, glow)
const q = new THREE.Quaternion();
const e3 = new THREE.Euler();
const facingM = new THREE.Matrix4();
const O = new THREE.Vector3();
const lookV = new THREE.Vector3();
// (a creature's turn: facing where its mood has it look, or its nose (−z) along its heading)
const creatureTurn = (m) => {
  if (m.look) return q.setFromRotationMatrix(facingM.lookAt(O, lookV.set(m.look[0], m.look[1], m.look[2]), Y));
  return q.setFromAxisAngle(Y, m.heading + Math.PI);
};
const v = new THREE.Vector3();
const spin = (seed, t, rate = 0.02) => {
  const r = seededRng(seed);
  const a = r();
  return e3.set(a * TAU, r() * TAU + TAU * frac((t * rate * (r() - 0.5)) / TAU), r() * TAU);
};

function place(kind, e, t, w, budget, put, names, life, view) {
  const { at, size } = e;
  // (a middle-layer wonder's entry has no row but the wonder itself, nearThings.js's: its kind and its seed, so a
  // pulsar of theirs has its traits. Without it the first one come near threw, every frame)
  const row = e.row ?? e.wonder;
  const seed = row?.seed ?? 1n;
  const s = size * w;
  q.setFromEuler(spin(seed, t, 0));
  if (kind === 'comet') {
    const c = cometParts(row, t);
    q.setFromEuler(spin(seed, t, 0.05));
    put('nucleus', c.head, q, s, s, s);
    put('coma', c.head, q, c.coma, c.coma, c.coma, w);
    q.setFromUnitVectors(Y, v.set(...c.tail.dir));
    put('tail', c.head, q, c.coma * 0.7, c.tail.length * size, c.coma * 0.7, w);
    return;
  }
  if (kind === 'field' || kind === 'icefield') {
    const n = perOf('rocks', budget);
    const k = size / 60;
    for (const r of fieldRocks(row, n)) {
      q.setFromEuler(e3.set(r.x, r.y + t * 0.01 * (r.shape - 1), r.z));
      put(kind === 'field' ? 'rocks' : 'shards', [at[0] + r.x, at[1] + r.y, at[2] + r.z], q, r.r * k * w, r.r * k * w, r.r * k * w);
    }
    return;
  }
  if (kind === 'derelict') {
    // (turning slowly, its own way, as lane 2's did)
    q.setFromEuler(spin(seed, t, 0.02));
    put('hull', at, q, s, s, s);
    return;
  }
  if (kind === 'rig') {
    put('rock', at, q, s * 0.8, s * 0.8, s * 0.8);
    q.identity();
    for (const p of ['tower', 'lights']) put(p, at, q, s, s, s, p === 'lights' ? w : 1);
    for (const h of rigHaulers(row, PER.haulers, t)) {
      q.setFromAxisAngle(Y, h.heading);
      put('haulers', h.at, q, s * 0.25, s * 0.25, s * 0.25);
    }
    return;
  }
  if (kind === 'debris') {
    const r = seededRng(seed);
    for (let i = 0, n = perOf('pieces', budget); i < n; i++) {
      const p = [at[0] + (r() * 2 - 1) * size, at[1] + (r() * 2 - 1) * size * 0.4, at[2] + (r() * 2 - 1) * size];
      q.setFromEuler(e3.set(r() * TAU + t * 0.01, r() * TAU, r() * TAU));
      const k = size * (0.04 + 0.1 * r()) * w;
      put('pieces', p, q, k, k, k);
    }
    return;
  }
  if (kind === 'fleet') {
    for (const sh of fleetLayout(row, at)) {
      q.setFromAxisAngle(Y, sh.heading);
      put('ships', sh.at, q, sh.length * w, sh.length * w, sh.length * w);
    }
    return;
  }
  if (kind === 'storm') {
    // (lightning inside its cloud: a spark here for a moment, then somewhere else; none when the
    // visitor asks for less motion)
    if (prefersReducedMotion()) return; // (the system's setting or the site's, asked now: either can change mid-flight)
    const r = seededRng(seed);
    for (let i = 0; i < PER.sparks; i++) {
      const f = frac(t / (0.9 + r()) + r());
      const p = [at[0] + (r() * 2 - 1) * size * 0.5, at[1] + (r() * 2 - 1) * size * 0.25, at[2] + (r() * 2 - 1) * size * 0.5];
      const k = size * 0.06;
      put('sparks', p, q, k, k, k, f < 0.05 ? w : 0);
    }
    return;
  }
  if (kind === 'herd') {
    // (its kind's own part, each where its mood has it: creatures.js)
    const list = life.herd(e, herdBodies(row, perOf('bodies', budget, row), t), view, t);
    const part = HERD_PARTS[life.species(e.id)];
    for (const m of list) {
      const k = m.size * w;
      put(part, m.at, creatureTurn(m), k, k, k);
    }
    return;
  }
  if (kind === 'swarm') {
    const r = seededRng(seed);
    for (let i = 0, n = perOf('motes', budget); i < n; i++) {
      const a = TAU * frac(t / (20 + 30 * r()) + r());
      const d = size * (0.5 + r());
      const k = size * 0.05;
      put('motes', [at[0] + Math.cos(a) * d, at[1] + (r() - 0.5) * size, at[2] + Math.sin(a) * d], q, k, k, k, w);
    }
    // (and its ember skitters, round it, or round a drive that boosted through)
    for (const m of life.swarm(e, perOf('skitters', budget), view, t)) {
      const k = m.size * w;
      put('skitters', m.at, creatureTurn(m), k, k, k);
    }
    return;
  }
  if (kind === 'pulsar' || kind === 'magnetar') {
    put('star', at, q.identity(), s, s, s);
    put('halo', at, q, size * 1.2, size * 1.2, size * 1.2, w);
    const tr = traitsOf(row);
    for (const d of beamDirs(tr, t)) {
      q.setFromUnitVectors(Y, v.set(...d));
      put('beams', at, q, size * 2, size * tr.beam, size * 2, w);
    }
    return;
  }
  if (kind === 'dwarf') {
    q.setFromEuler(spin(seed, t, 0.01));
    put('ball', at, q, s, s, s);
    put('halo', at, q, size * 1.6, size * 1.6, size * 1.6, w * traitsOf(row).warmth);
    return;
  }
  if (kind === 'wormhole') {
    put('throat', at, q.identity(), s, s, s);
    put('ring', at, q, s, s, s, w);
    put('halo', at, q, s, s, s, w);
    // (smeared starlight: short arcs at the rim, turned round it slowly)
    for (let i = 0; i < PER.arcs; i++) {
      const a = TAU * (i / PER.arcs + frac(t / 90));
      put('arcs', at, q, s * (1 + 0.08 * i), s * (1 + 0.08 * i), s, w * (0.4 + 0.15 * i), a);
    }
    return;
  }
  if (kind === 'beacon') {
    put('body', at, q, s, s, s);
    const b = blink(seed, t) * w;
    put('lamp', at, q, size * 1.6, size * 1.6, size * 1.6, b);
    return;
  }
  // (one of each part at its place: an outpost, a relay, a monolith, a forming star, a shipyard)
  for (const p of names) put(p, at, q, s, s, s, w);
}

function createKindDrawer(kind, group, { prepare, tier, budget }) {
  const parts = partsOf(kind, tier);
  const names = parts.map((p) => p.name);
  const meshes = new Map(); // part name → { mesh, part, cap, n }
  // (from mid up, each part Meshy made in its place, when it comes: ../meshyProps.js; a `lazy` one
  // only once it's first drawn)
  const upgrade = (part) => {
    part.asked = true;
    upgradePart(part, {
      tier,
      swapped: (p) => {
        const m = meshes.get(p.name);
        if (!m) return;
        m.mesh.geometry = p.geometry;
        m.mesh.material = p.material;
      },
    });
  };
  for (const part of parts) if (part.prop && !part.lazy) upgrade(part);
  // (a herd's or a swarm's creatures take a ship near as their kinds do: creatures.js)
  const life = kind === 'herd' || kind === 'swarm' ? createLife() : null;
  const eye = new THREE.Vector3();
  const colour = new THREE.Color();
  const m4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  let anchor = [0, 0, 0];
  let shown = 0;
  const meshOf = (name, need) => {
    let m = meshes.get(name);
    if (m && m.cap >= need) return m;
    const part = parts.find((p) => p.name === name);
    if (m) {
      m.mesh.removeFromParent();
      m.mesh.dispose();
    }
    const cap = Math.max(need, (m?.cap ?? 8) * 2);
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, cap);
    mesh.name = `things:${kind}:${name}`;
    mesh.frustumCulled = false;
    mesh.count = 0;
    mesh.setColorAt(0, colour.setRGB(1, 1, 1));
    group.add(mesh);
    prepare?.(mesh);
    m = { mesh, part, cap, n: 0 };
    meshes.set(name, m);
    return m;
  };
  const facing = new THREE.Quaternion(); // (the camera's turn: a glow's quad faces it)
  const rollQ = new THREE.Quaternion();
  const under = new THREE.Quaternion();
  const Z = new THREE.Vector3(0, 0, 1);
  // (a glow's quad faces the camera, turned `roll` about the way it faces)
  // (a part built from the hull's kit is several, a material each, `of` the part it stands for: each is put where that was)
  const kit = new Map();
  for (const p of parts) if (p.of) kit.set(p.of, [...(kit.get(p.of) ?? []), p.name]);
  const put = (name, at, quat, sx, sy, sz, glow = 1, roll = 0) => {
    const made = kit.get(name);
    if (made) {
      for (const n of made) putOne(n, at, quat, sx, sy, sz, glow, roll);
      return;
    }
    putOne(name, at, quat, sx, sy, sz, glow, roll);
  };
  const putOne = (name, at, quat, sx, sy, sz, glow, roll) => {
    const m = meshOf(name, 1);
    if (m.n >= m.cap) return;
    if (m.part.lazy && !m.part.asked) upgrade(m.part);
    pos.set(at[0] - anchor[0], at[1] - anchor[1], at[2] - anchor[2]);
    const turn = m.part.billboard ? (roll ? rollQ.setFromAxisAngle(Z, roll).premultiply(facing) : facing) : quat;
    m4.compose(pos, turn, sc.set(sx, sy, sz));
    m.mesh.setMatrixAt(m.n, m4);
    if (m.part.additive) colour.setScalar(glow);
    else if (m.part.tint) colour.set(m.part.tint).offsetHSL(0, 0, ((m.n * 0.618) % 1 - 0.5) * 0.12);
    else colour.setRGB(1, 1, 1);
    m.mesh.setColorAt(m.n, colour);
    m.n++;
  };
  return {
    update(entries, camera, t) {
      // (room for this frame's instances, grown before writing so none is dropped)
      const list = entries.slice(0, ENTRIES);
      for (const p of parts) if (p.many) meshOf(p.name, list.length * perOf(p.many, budget, list[0]?.row));
      for (const m of meshes.values()) m.n = 0;
      if (list.length) anchor = anchorOf(list[0].at);
      // (as this group has it: the scene turns the whole map by the ship's yaw, so the camera's turn alone would lay a glow flat)
      if (camera?.getWorldQuaternion) camera.getWorldQuaternion(facing).premultiply(group.getWorldQuaternion(under).invert());
      shown = 0;
      // (where the one looking is, in the map's own units: what a herd or a swarm senses)
      const view = life ? life.see(camera?.getWorldPosition ? group.worldToLocal(camera.getWorldPosition(eye)).toArray() : null, t) : null;
      for (const e of list) {
        const w = weightOf(e);
        if (!(w > 0.001)) continue;
        place(kind, e, t, w, budget, put, names, life, view);
        shown++;
      }
      for (const m of meshes.values()) {
        m.mesh.position.set(anchor[0], anchor[1], anchor[2]);
        m.mesh.count = m.n;
        m.mesh.visible = m.n > 0;
        m.mesh.instanceMatrix.needsUpdate = true;
        if (m.mesh.instanceColor) m.mesh.instanceColor.needsUpdate = true;
      }
    },
    shown: () => shown,
    dispose() {
      for (const m of meshes.values()) {
        m.mesh.removeFromParent();
        m.mesh.dispose();
      }
      meshes.clear();
      for (const p of parts) {
        p.gone = true;
        p.geometry.dispose();
        p.material.dispose();
      }
    },
  };
}

const HOLEY = ['hole', 'quasar'];
const NONE = [];

export function createThingDrawers({ budget = () => null, tier = 'mid' } = {}) {
  const made = new Map(); // kind → its drawer
  const holes = []; // (the black holes drawn near, one list kept: asked for every frame)
  const drawers = {};
  for (const kind of DRAWN)
    drawers[kind] = (group, { prepare } = {}) => {
      const d = createKindDrawer(kind, group, { prepare, tier, budget });
      made.set(kind, d);
      return d;
    };
  // (a comet photoreal when the address asks, `?comets=photo`: cometDrawer.js; today's stone, puff and cone if not)
  if (cometMode() === 'photo')
    drawers.comet = (group) => {
      const d = createCometDrawer(group);
      made.set('comet', d);
      return d;
    };
  // (and a quasar, a black hole as the gargantuan's is: gargantuans.js builds it)
  for (const kind of [...GIANT_KINDS, 'quasar'])
    drawers[kind] = (group, { prepare } = {}) => {
      const d = createGiantDrawer(kind, group, { prepare, budget });
      made.set(kind, d);
      return d;
    };
  return {
    drawers,
    drawn: () => Object.fromEntries([...made].map(([k, d]) => [k, d.shown()])),
    // the generated black hole nearest the camera, a gargantuan's or a quasar's, of those drawn near (gargantuans.js's lens), or null
    lens() {
      const a = made.get('hole')?.lens?.() ?? null;
      const b = made.get('quasar')?.lens?.() ?? null;
      return a && b ? (a.d <= b.d ? a : b) : (a ?? b);
    },
    // how much of a generated black hole the trace draws, 0 … 1 (its drawer's: gargantuans.js)
    traced(id, take) {
      for (const kind of HOLEY) made.get(kind)?.traced?.(id, take);
    },
    // every one drawn near, [{ id, at, r, disk, axis, k }]: what pulls a ship (the scene's wells) reads them,
    // and what lights what's near them (the scene's lights)
    holes() {
      holes.length = 0;
      for (const kind of HOLEY) for (const h of made.get(kind)?.holes?.() ?? NONE) holes.push(h);
      return holes;
    },
  };
}
