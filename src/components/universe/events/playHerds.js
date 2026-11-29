// The herds played (herds.js's rules): a migration, a herd of purrgil the
// size of gargantuans crossing your view (the universe's wildlife, whoever
// you fly with), and a bloom, a drift of glowing things round a middle
// ahead of you, pulsing as they go. One player of the events' contract
// (sceneEvents.js), registering each while it runs: one of each kind at a
// time. Neither holds the director (their rows' `holds`): they're sights.
//
// createHerdsPlay(deps) → {
//   kinds: HERDS ('migration', 'bloom'),
//   start(id, ship, ctx) → whether it started: the herd on migrationPath's
//     crossing, starting with its lead just out of view (forced with no room
//     for it, a note, EVENT.noRoom, and false); the bloom on bloomPlan's
//     middle ahead (the same with no room), half as many on a phone,
//   update(dt, t, live) → moving: the herd on its way, each member growing
//     onto it and shrinking off it, with a slow bob and nod (none with
//     reduced motion), let go once the last of them is past its far end (or
//     after half as long again as the most its row lasts); the bloom's
//     things drifting and pulsing (held still with reduced motion), faded
//     as you leave them behind, let go after its life or once you're
//     BLOOM.gone off,
//   herd() → the migration's path (migrationPath's), or null; bloom() → the
//     bloom's plan (bloomPlan's), or null,
//   running() → [{ id, kind, name, at, big, from }] (a herd's at where its
//     lead is now; a bloom's its middle), count, busy, drop(id), clear(),
//     dispose(),
// }
// Its looks, each made when first wanted (and made ready then, `prepare`),
// hidden at rest: the herd, two instanced meshes on a purrgil merged to two
// geometries (leviathans.js's purrgilBody), its back and its belly, in the
// pod's two colours and sharing one set of matrices: two draw calls while it
// crosses. The bloom, one instanced mesh of small domes in an added-light
// basic material, each its own colour from the engines' cyan to the
// nebula's violet lifted past the bloom's threshold (hot()): one draw call.
// No shader.
//
// deps: values `group` (the map), `small` (a phone's: coarser purrgil, half
// the bloom), `reduced`; and, read when wanted, `emit` (the crew's lines),
// `note(text)` (the HUD's), `prepare(o)` (the scene's warm), `solids()` (the
// frame's).

import * as THREE from 'three';
import { hot } from '../../../lib/three/canvasTexture';
import { EVENTS } from '../director';
import { purrgilBody } from '../leviathans';
import { PALETTE } from '../palette';
import { SOLIDS } from '../ship';
import { EVENT } from '../words';
import { BLOOM, HERDS, MIGRATION, bloomPlan, herdAt, herdPast, jellyAt, migrationPath } from './herds';

// the bloom's look: how bright each thing is (its veil, and its colour lifted
// past the bloom's threshold), and a dome's segments round and down
export const JELLY = Object.freeze({ opacity: 0.55, glow: 3.2, segments: Object.freeze([16, 6]), small: Object.freeze([10, 4]) });
const LONGEST = 1.5; // (a herd still crossing past this many times the most its row lasts is let go)

const posOf = (s) => [s.x, s.y ?? 0, s.z];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

export function createHerdsPlay(deps) {
  const { group, small = false, reduced = false } = deps;
  const { emit = () => {}, note = () => {}, prepare = () => {}, solids = () => SOLIDS } = deps;

  const on = new Map(); // kind → { id, kind, name, at, big, from, age, … }
  let n = 0;

  const shows = (mesh) => {
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false; // (its instances move: its bounds would be stale)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    prepare(mesh);
    return mesh;
  };

  // ── the herd's look ──
  let herd = null; // { back, belly }
  const herdOf = () => {
    if (herd) return herd;
    const body = purrgilBody({ small });
    const max = MIGRATION.n[1];
    const back = new THREE.InstancedMesh(body.back, new THREE.MeshStandardMaterial({ color: body.colours.back, roughness: 0.85, metalness: 0.05 }), max);
    const belly = new THREE.InstancedMesh(body.belly, new THREE.MeshStandardMaterial({ color: body.colours.belly, roughness: 0.9 }), max);
    back.name = 'a migration’s backs';
    belly.name = 'a migration’s bellies';
    belly.instanceMatrix = back.instanceMatrix; // (one set of matrices, both meshes)
    herd = { back: shows(back), belly: shows(belly) };
    return herd;
  };

  // ── the bloom's look ──
  let jelly = null;
  const cyan = hot(PALETTE.engine.hex, JELLY.glow);
  const violet = hot(PALETTE.nebula.hex, JELLY.glow);
  const jellyOf = () => {
    if (jelly) return jelly;
    const [round, down] = small ? JELLY.small : JELLY.segments;
    const dome = new THREE.SphereGeometry(1, round, down, 0, Math.PI * 2, 0, Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: JELLY.opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    jelly = new THREE.InstancedMesh(dome, mat, BLOOM.n[1]);
    jelly.name = 'a bloom';
    for (let i = 0; i < BLOOM.n[1]; i++) jelly.setColorAt(i, cyan); // (its colours, made before it's made ready)
    return shows(jelly);
  };

  const m4 = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const nod = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  const colour = new THREE.Color();
  const spot = { at: [0, 0, 0], size: 0, nod: 0 };

  const end = (kind) => {
    if (!on.delete(kind)) return;
    const meshes = kind === 'migration' ? [herd?.back, herd?.belly] : [jelly];
    for (const m of meshes) {
      if (!m) continue;
      m.visible = false;
      m.count = 0;
    }
  };
  const register = (id, ship, where, more = {}) => {
    n += 1;
    const s = { id: `${id}:${n}`, kind: id, name: EVENT.name[id], at: where, big: Boolean(EVENTS[id]?.big), from: posOf(ship), age: 0, ...more };
    on.set(id, s);
    return s;
  };

  // ── each one's frame ──
  const stepHerd = (s, dt) => {
    s.age += dt;
    const { back } = herd;
    for (let i = 0; i < s.path.n; i++) {
      herdAt(s.path, s.age, i, spot, reduced);
      q.copy(s.turn).multiply(nod.setFromAxisAngle(X, spot.nod));
      back.setMatrixAt(i, m4.compose(at.set(spot.at[0], spot.at[1], spot.at[2]), q, size.setScalar(spot.size)));
      if (i === 0) for (let c = 0; c < 3; c++) s.at[c] = spot.at[c]; // (where its lead is now)
    }
    back.instanceMatrix.needsUpdate = true;
    if (herdPast(s.path, s.age) || s.age - s.path.start > LONGEST * EVENTS.migration.lasts[1]) end(s.kind);
  };
  const stepBloom = (s, dt, live) => {
    s.age += dt;
    // (fading as you leave it behind, gone past BLOOM.gone)
    const d = live ? far(posOf(live), s.plan.at) : 0;
    const k = 1 - smooth(BLOOM.gone[0], BLOOM.gone[1], d);
    for (let i = 0; i < s.count; i++) {
      jellyAt(s.plan, i, s.age, spot, reduced);
      jelly.setMatrixAt(i, m4.compose(at.set(spot.at[0], spot.at[1], spot.at[2]), s.turns[i], size.setScalar(spot.size * k)));
    }
    jelly.instanceMatrix.needsUpdate = true;
    if (s.age >= s.plan.life || d > BLOOM.gone[1]) end(s.kind);
  };

  // ── each one's start ──
  const startHerd = (ship, rand, round, ctx) => {
    const path = migrationPath(ship, rand, round);
    if (!path) {
      if (ctx?.force) note(EVENT.noRoom);
      return false;
    }
    const { back, belly } = herdOf();
    // (the way each faces: its nose (−z) along the crossing, its back up)
    const way = new THREE.Vector3(...path.along);
    const up = new THREE.Vector3(...path.up);
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, way.clone().negate()), up, way.clone().negate()));
    const s = register('migration', ship, [0, 0, 0], { path, turn, age: path.start });
    back.count = belly.count = path.n;
    stepHerd(s, 0); // (placed before it's first drawn)
    back.visible = belly.visible = true;
    note(EVENT.migration);
    emit({ type: 'event', id: 'migration' });
    return true;
  };
  const startBloom = (ship, rand, round, ctx) => {
    const plan = bloomPlan(ship, rand, round);
    if (!plan) {
      if (ctx?.force) note(EVENT.noRoom);
      return false;
    }
    const mesh = jellyOf();
    const count = small ? Math.ceil(plan.n / 2) : plan.n;
    const turns = [];
    for (let i = 0; i < count; i++) {
      const j = plan.jellies[i];
      mesh.setColorAt(i, colour.copy(cyan).lerp(violet, j.hue));
      turns.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(...j.tilt)));
    }
    mesh.instanceColor.needsUpdate = true;
    const s = register('bloom', ship, [...plan.at], { plan, count, turns });
    mesh.count = count;
    stepBloom(s, 0, ship);
    mesh.visible = true;
    note(EVENT.bloom);
    emit({ type: 'event', id: 'bloom' });
    return true;
  };

  return {
    kinds: [...HERDS],
    start(id, ship, ctx = null) {
      if (!HERDS.includes(id) || !ship || on.has(id)) return false;
      const rand = ctx?.rand ?? Math.random;
      const round = ctx?.solids ?? solids();
      return id === 'migration' ? startHerd(ship, rand, round, ctx) : startBloom(ship, rand, round, ctx);
    },
    update(dt, t, live) {
      if (!on.size) return false;
      const herdOn = on.get('migration');
      if (herdOn) stepHerd(herdOn, dt);
      const bloomOn = on.get('bloom');
      if (bloomOn) stepBloom(bloomOn, dt, live);
      return on.size > 0;
    },
    herd: () => on.get('migration')?.path ?? null,
    bloom: () => on.get('bloom')?.plan ?? null,
    running: () => [...on.values()].map(({ id, kind, name, at, big, from }) => ({ id, kind, name, at, big, from })),
    get count() {
      return on.size;
    },
    get busy() {
      for (const s of on.values()) if (EVENTS[s.kind]?.holds) return true;
      return false;
    },
    drop(id) {
      for (const s of on.values()) if (s.id === id) return end(s.kind);
    },
    clear() {
      for (const kind of [...on.keys()]) end(kind);
    },
    dispose() {
      for (const m of [herd?.back, herd?.belly, jelly]) {
        if (!m) continue;
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
        m.dispose();
      }
      herd = null;
      jelly = null;
    },
  };
}
