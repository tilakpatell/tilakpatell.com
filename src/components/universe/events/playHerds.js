// The herds played (herds.js's rules): a migration, a herd the size of
// gargantuans crossing your view, and a bloom, a drift of lantern jellies
// round a middle ahead of you, pulsing as they go. Who a migration is depends
// on where you are and whose crew you fly (species.js: the Rime's are rime
// rays, the reefs' drift whales, a Star Wars crew's often the purrgil), and
// each takes you as its kind does (temper.js): the whales come to pace a
// slow ship, the rays bolt from a fast one, the purrgil jump away when shot
// at, the jellies drift in to your lights and flash when you boost through.
// One player of the events' contract (sceneEvents.js), registering each
// while it runs: one of each kind at a time. Neither holds the director
// (their rows' `holds`): they're sights.
//
// createHerdsPlay(deps) → {
//   kinds: HERDS ('migration', 'bloom'),
//   start(id, ship, ctx) → whether it started: the herd on migrationPath's
//     crossing, starting with its lead just out of view, its species picked
//     for where the ship is and the crew (`ctx.species` a check's own) (forced
//     with no room for it, a note, EVENT.noRoom, and false); the bloom on
//     bloomPlan's middle ahead, tinted for where it is (the same with no
//     room), half as many on a small screen; the crew identifies the lit
//     shoal when a pilot draws close,
//   update(dt, t, live) → moving: the herd on its way (as quick as its mood
//     makes it), each member growing onto it and shrinking off it, with a
//     slow bob and nod (none with reduced motion), bent by its mood and turned
//     to where it looks; let go once the last of them is past its far end
//     (or after half as long again as the most its row lasts, or once every
//     purrgil has jumped); the bloom's jellies drifting and pulsing (held
//     still with reduced motion), drawn in, flashing or scattering as their
//     mood has it, faded as you leave them behind, let go after its life or
//     once you're BLOOM.gone off,
//   hit(from, to) → { at (a Vector3), down: false } for a bolt that strikes one of the
//     migration (its kind startled), null for anything else (a near miss, or
//     a bolt through the bloom, startles them all the same),
//   herd() → the migration's path (migrationPath's, with its `species`), or
//     null; bloom() → the bloom's plan (bloomPlan's), or null; mood(kind) →
//     the running one's mood (temper.js's), or null,
//   running() → [{ id, kind, name, at, big, from }] (a herd's at where its
//     lead is now; a bloom's its middle), count, busy, drop(id), clear(),
//     dispose(),
// }
// Its looks, each made when first wanted (and made ready then, `prepare`),
// hidden at rest: a species' herd, two instanced meshes on a purrgil merged
// to two geometries (leviathans.js's purrgilBody), its back and its belly, in
// the species' two colours and sharing one set of matrices; from mid up its
// own model takes the back's place (meshyProps.js, warmed ahead), skinned and
// swimming, each member a beat apart (creatureLook.js's swim, by setMorphAt),
// the belly hidden: one draw call while it crosses. From mid up a herd isn't
// drawn till its model is in (or its file has failed), so a whale is never
// first seen as the built purrgil. The bloom, one instanced mesh of small
// domes in an added-light basic material (Meshy's jelly in their place from
// mid up, painted, its ribs on it, its bell pulsing and its tentacles
// swaying, each its own beat; not drawn till it's in), each its own colour
// between the place's two, lifted past the bloom's threshold (hot()): one
// draw call. No shader. With reduced motion, neither swims.
//
// deps: values `group` (the map), `small` (a phone's: coarser purrgil, half
// the bloom), `reduced`, `tier` (lib/device's, unless given), `loader` (a
// test's stand-in for the models' loader); and, read when
// wanted, `emit` (the crew's lines), `note(text)` (the HUD's), `prepare(o)`
// (the scene's warm), `solids()` (the frame's).

import * as THREE from 'three';
import { device } from '../../../lib/device';
import { sectorAt } from '../../../lib/space/address.js';
import { hot } from '../../../lib/three/canvasTexture';
import { TONE, paint, skin, skinMaps, swim, swimAt } from '../creatureLook';
import { EVENTS } from '../director';
import { purrgilBody } from '../leviathans';
import { PROPS, fitted, loadProp, morphReady, propNow, propReady, upgrade } from '../meshyProps';
import { regionOf } from '../regionOf';
import { SOLIDS } from '../ship';
import { EVENT } from '../words';
import { BLOOM, HERDS, MIGRATION, bloomPlan, herdAt, herdPast, jellyAt, migrationPath } from './herds';
import { fadeIn } from '../arrive';
import { SPECIES, bloomTints, migrantOf } from './species';
import { nearestOf } from './zones';
import { bend, createMood, gone, paceOf, sense } from './temper';

// the bloom's look: how bright each thing is (its veil, and its colour lifted
// past the bloom's threshold), and a dome's segments round and down
export const JELLY = Object.freeze({ opacity: 0.55, glow: 3.2, segments: Object.freeze([16, 6]), small: Object.freeze([10, 4]) });
const LONGEST = 1.5; // (a herd still crossing past this many times the most its row lasts is let go)
// how near a bolt startles them, in a member's sizes (a migration's) or the bloom's spread
const STARTLE = Object.freeze({ herd: 3, bloom: 1 });
const TURN = 2; // (how quickly one turns to where it looks: the rest of the way, this many times a second)
const HERD_IN = 2.5; // (a migration grows on over this from the frame it’s first seen, s)
const HERD_OUT = 2.5; // (and shrinks off smoothly over this before its time runs out, s)
const WAIT_MODEL = 20; // (and is let go unseen if its model isn’t in after this, s)

const posOf = (s) => [s.x, s.y ?? 0, s.z];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const smooth = (a, b, v) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const regionAround = (ship) => regionOf(sectorAt(ship.x, ship.y ?? 0, ship.z));
// how near the segment a–b passes c
function passes(a, b, c) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const k = l2 > 0 ? Math.min(1, Math.max(0, ((c[0] - a[0]) * d[0] + (c[1] - a[1]) * d[1] + (c[2] - a[2]) * d[2]) / l2)) : 0;
  return Math.hypot(a[0] + d[0] * k - c[0], a[1] + d[1] * k - c[1], a[2] + d[2] * k - c[2]);
}
const arr = (v) => (v?.isVector3 ? [v.x, v.y, v.z] : v);

export function createHerdsPlay(deps) {
  const { group, small = false, reduced = false, tier = device().tier, loader } = deps;
  const { emit = () => {}, note = () => {}, prepare = () => {}, solids = () => SOLIDS } = deps;

  const on = new Map(); // kind → { id, kind, name, at, big, from, age, … }
  let n = 0;
  let gonePlay = false;

  const shows = (mesh) => {
    mesh.count = 0;
    mesh.visible = false;
    mesh.frustumCulled = false; // (its instances move: its bounds would be stale)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(mesh);
    prepare(mesh);
    return mesh;
  };

  // ── a herd’s look, a species each ──
  const looks = new Map(); // species → { back, belly, model }
  const lookOf = (species) => {
    if (looks.has(species)) return looks.get(species);
    const body = purrgilBody({ small });
    const colours = species === 'purrgil' ? body.colours : SPECIES[species].colours;
    const max = MIGRATION.n[1];
    const back = new THREE.InstancedMesh(body.back, new THREE.MeshStandardMaterial({ color: colours.back, roughness: 0.85, metalness: 0.05 }), max);
    const belly = new THREE.InstancedMesh(body.belly, new THREE.MeshStandardMaterial({ color: colours.belly, roughness: 0.9 }), max);
    back.name = `a migration’s backs (${species})`;
    belly.name = `a migration’s bellies (${species})`;
    belly.instanceMatrix = back.instanceMatrix; // (one set of matrices, both meshes)
    // (`ready`: what it’s drawn as is settled, its model or, low or failed, the built body)
    const look = { back: shows(back), belly: shows(belly), model: false, ready: tier === 'low', species };
    looks.set(species, look);
    // (from mid up its own model, swimming, in the built body’s place: the belly no longer wanted.
    // Wait for prepare() to resolve before marking ready so its programs are warm before first draw)
    const settle = (ok) => {
      if (gonePlay) return;
      if (!ok || look.model) {
        look.ready = true;
        return;
      }
      look.model = true;
      belly.visible = false;
      belly.count = 0;
      const done = () => {
        if (!gonePlay) look.ready = true;
      };
      if (deps.prepare) Promise.resolve(prepare(back)).then(done, done);
      else done();
    };
    upgrade(back, SPECIES[species].model, { tier, free: true, swim: true, loader }).then(settle);
    if (back.userData.prop) settle(true);
    return look;
  };
  // (a herd’s or a bloom’s swim, a beat apart for each: its weights in the instanced mesh’s morph
  // texture, meshyProps.js’s morphReady)
  const weights = { morphTargetInfluences: [0, 0] };
  const swimEach = (mesh, species, i, t) => {
    if (!mesh.morphTexture) return;
    if (reduced) weights.morphTargetInfluences[0] = weights.morphTargetInfluences[1] = 0;
    else swimAt(species, t, i * 1.3, weights.morphTargetInfluences);
    mesh.setMorphAt(i, weights);
    mesh.morphTexture.needsUpdate = true;
  };

  // ── the bloom’s look ──
  let jelly = null;
  const jellyOf = () => {
    if (jelly) return jelly;
    const [round, down] = small ? JELLY.small : JELLY.segments;
    const dome = new THREE.SphereGeometry(1, round, down, 0, Math.PI * 2, 0, Math.PI / 2);
    // Both faces add light without writing depth, so they can be drawn together.
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, forceSinglePass: true, transparent: true, opacity: JELLY.opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    jelly = new THREE.InstancedMesh(dome, mat, BLOOM.n[1]);
    jelly.name = 'a bloom';
    const first = hot(bloomTints(null)[0], JELLY.glow);
    for (let i = 0; i < BLOOM.n[1]; i++) jelly.setColorAt(i, first); // (its colours, made before it’s made ready)
    const mesh = shows(jelly);
    mesh.userData.ready = tier === 'low';
    // (from mid up Meshy’s jelly, bell and tentacles, in the dome’s place: painted, its ribs on it,
    // pulsing, in the same added light; wait for prepare() before marking ready)
    const swapIn = (p) => {
      if (gonePlay || mesh !== jelly) return;
      if (!p || mesh.userData.prop) {
        mesh.userData.ready = true;
        return;
      }
      const g = swim(skin(paint(fitted(p.geometry, dome, PROPS[SPECIES.jelly.model]), 'jelly'), 'jelly'), 'jelly');
      mesh.geometry = g;
      morphReady(mesh);
      dome.dispose();
      mesh.material.vertexColors = true;
      mesh.material.map = skinMaps('jelly').map;
      mesh.material.color.setScalar(TONE);
      mesh.material.needsUpdate = true;
      mesh.userData.prop = SPECIES.jelly.model;
      const done = () => {
        if (!gonePlay && mesh === jelly) mesh.userData.ready = true;
      };
      if (deps.prepare) Promise.resolve(prepare(mesh)).then(done, done);
      else done();
    };
    if (tier !== 'low') {
      if (propReady(SPECIES.jelly.model)) swapIn(propNow(SPECIES.jelly.model));
      else loadProp(SPECIES.jelly.model, { loader }).then(swapIn);
    }
    return mesh;
  };

  const m4 = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3();
  const want = new THREE.Quaternion();
  const nod = new THREE.Quaternion();
  const X = new THREE.Vector3(1, 0, 0);
  const O = new THREE.Vector3();
  const look = new THREE.Vector3();
  const upV = new THREE.Vector3();
  const colour = new THREE.Color();
  const spot = { at: [0, 0, 0], size: 0, nod: 0, glow: 1 };
  const bent = { at: [0, 0, 0], size: 1, glow: 1, look: null, sync: 0 };
  const member = { at: [0, 0, 0], size: 0, i: 0, up: null, ahead: null, lead: false };

  const hide = (meshes) => {
    for (const m of meshes) {
      if (!m) continue;
      m.visible = false;
      m.count = 0;
    }
  };
  const end = (kind) => {
    const s = on.get(kind);
    if (!s) return;
    on.delete(kind);
    if (kind === 'migration') hide([s.look.back, s.look.belly]);
    else hide([jelly]);
  };
  const register = (id, ship, where, more = {}) => {
    n += 1;
    const s = { id: `${id}:${n}`, kind: id, name: EVENT.name[id], at: where, big: Boolean(EVENTS[id]?.big), from: posOf(ship), age: 0, shot: false, told: new Set(), ...more };
    on.set(id, s);
    return s;
  };
  // (a line said once an event, when its mood first comes to it)
  const tell = (s, key) => {
    const text = SPECIES[s.species]?.[key];
    if (!text || s.told.has(key)) return;
    s.told.add(key);
    note(text);
  };

  // ── each one's frame ──
  const stepHerd = (s, dt, live) => {
    const { path, mood } = s;
    const ship = live ? posOf(live) : null;
    // (what it senses: how near the nearest of them is, how fast you come, a shot since the last frame)
    let near = Infinity;
    let lead = 0;
    if (ship)
      for (let i = 0; i < path.n; i++) {
        const w = s.where[i];
        if (!(w[3] > 0)) continue;
        const d = far(w, ship);
        if (d < near) [near, lead] = [d, i];
      }
    sense(mood, { dt, size: path.scale, near, speed: live?.speed ?? 0, shot: s.shot, lead });
    s.shot = false;
    if (mood.alarm >= 0.8) tell(s, 'startled');
    else if (mood.lure > 0.5) tell(s, 'drawn');
    // (its crossing waits, just out of view, till its model is in, and it grows on from the frame it's first seen:
    // a model come late never shows the whole herd at once; one that never comes, the herd is let go unseen)
    if (s.look.ready) {
      s.age += dt * paceOf(mood);
      s.seen += dt;
    } else s.wait += dt;
    const maxAge = LONGEST * EVENTS.migration.lasts[1];
    const seen = fadeIn(s.seen, HERD_IN) * (1 - smooth(maxAge - HERD_OUT, maxAge, s.age - path.start));
    const { back } = s.look;
    member.up = path.up;
    member.ahead = path.along;
    const k = dt > 0 ? 1 - Math.exp(-TURN * dt) : 0;
    for (let i = 0; i < path.n; i++) {
      herdAt(path, s.age, i, spot, reduced);
      member.at = spot.at;
      member.size = spot.size;
      member.i = i;
      member.lead = i === mood.lead;
      bend(mood, member, ship, bent);
      // (its own way’s turn and nod, or where it looks now, turned to over a moment)
      want.copy(s.turn).multiply(nod.setFromAxisAngle(X, spot.nod));
      if (bent.look) want.setFromRotationMatrix(m4.lookAt(O, look.set(...bent.look), upV.set(...path.up)));
      const turnNow = s.turns[i];
      if (dt > 0) turnNow.slerp(want, k);
      else turnNow.copy(want);
      const sz = spot.size * bent.size * seen;
      back.setMatrixAt(i, m4.compose(at.set(bent.at[0], bent.at[1], bent.at[2]), turnNow, size.setScalar(Math.max(sz, 1e-4))));
      swimEach(back, s.swims, i, s.age);
      const w = s.where[i];
      w[0] = bent.at[0];
      w[1] = bent.at[1];
      w[2] = bent.at[2];
      w[3] = sz;
      if (i === 0) for (let c = 0; c < 3; c++) s.at[c] = bent.at[c]; // (where its lead is now)
    }
    back.instanceMatrix.needsUpdate = true;
    // (from mid up, kept from view till its model is in: never first seen as the built purrgil)
    back.visible = s.look.ready;
    s.look.belly.visible = s.look.ready && !s.look.model;
    if (s.look.model) s.look.belly.count = 0;
    if (herdPast(path, s.age) || s.age - path.start > maxAge || s.wait > WAIT_MODEL || gone(mood, path.n)) end(s.kind);
  };
  const stepBloom = (s, dt, live) => {
    // (its light's clock runs from the frame it's first seen, never before: a jelly come late lights as one on time)
    const ready = Boolean(jelly.userData.ready);
    s.age += dt;
    if (ready) s.seen += dt;
    const ship = live ? posOf(live) : null;
    // (fading as you leave it behind, gone past BLOOM.gone)
    const d = ship ? far(ship, s.plan.at) : 0;
    const fade = 1 - smooth(BLOOM.gone[0], BLOOM.gone[1], d);
    if (ship && d < BLOOM.notice && s.seen >= BLOOM.fade[0] && s.seen < s.plan.life - BLOOM.fade[1] && s.identifiedAt == null) {
      s.identifiedAt = s.seen;
      note(SPECIES.jelly.note);
      emit({ type: 'event', id: 'bloom', species: 'jelly' });
    }
    let near = Infinity;
    if (ship) for (const w of s.where) near = Math.min(near, far(w, ship));
    sense(s.mood, { dt, size: s.size, near, speed: live?.speed ?? 0, shot: s.shot });
    s.shot = false;
    if (s.identifiedAt != null) {
      if (s.mood.flash > 0.9) tell(s, 'startled');
      else if (s.mood.lure > 0.5 && s.seen - s.identifiedAt >= BLOOM.fade[0]) tell(s, 'drawn');
    }
    for (let i = 0; i < s.count; i++) {
      jellyAt(s.plan, i, s.seen, spot, reduced, s.mood.lure);
      member.at = spot.at;
      member.size = s.plan.jellies[i].size;
      member.i = i;
      bend(s.mood, member, ship, bent);
      jelly.setMatrixAt(i, m4.compose(at.set(bent.at[0], bent.at[1], bent.at[2]), s.turns[i], size.setScalar(spot.size * bent.size)));
      swimEach(jelly, 'jelly', i, s.seen);
      // (its light in added blending: lit from nothing, so it fades in rather than appears)
      jelly.setColorAt(i, colour.copy(s.colours[i]).multiplyScalar(bent.glow * spot.glow * fade));
      const w = s.where[i];
      w[0] = bent.at[0];
      w[1] = bent.at[1];
      w[2] = bent.at[2];
    }
    jelly.instanceMatrix.needsUpdate = true;
    if (jelly.instanceColor) jelly.instanceColor.needsUpdate = true;
    jelly.visible = ready; // (from mid up, kept from view till Meshy's jelly is in)
    if (s.seen >= s.plan.life || (!ready && s.age >= s.plan.life) || d > BLOOM.gone[1]) end(s.kind);
  };

  // ── each one's start ──
  const startHerd = (ship, rand, round, ctx) => {
    const species = (ctx?.species && SPECIES[ctx.species] && ctx.species) || migrantOf({ region: regionAround(ship), side: ctx?.side, u: rand() });
    const path = migrationPath(ship, rand, round);
    if (!path) {
      if (ctx?.force) note(EVENT.noRoom);
      return false;
    }
    path.species = species;
    const herdLook = lookOf(species);
    const { back, belly } = herdLook;
    // (the way each faces: its nose (−z) along the crossing, its back up)
    const way = new THREE.Vector3(...path.along);
    const up = new THREE.Vector3(...path.up);
    const turn = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, way.clone().negate()), up, way.clone().negate()));
    const turns = Array.from({ length: path.n }, () => turn.clone());
    const where = Array.from({ length: path.n }, () => [0, 0, 0, 0]);
    const mood = createMood(SPECIES[species].temper, { id: null });
    // (its swim: the species' own, the drift whale's model swimming as a whale)
    const s = register('migration', ship, [0, 0, 0], { path, turn, turns, where, mood, species, swims: species, look: herdLook, age: path.start, seen: 0, wait: 0 });
    back.count = belly.count = path.n;
    stepHerd(s, 0, null); // (placed, and shown or kept from view, before it's first drawn)
    if (herdLook.model) belly.count = 0;
    note(SPECIES[species].note);
    emit({ type: 'event', id: 'migration', species });
    return true;
  };
  const startBloom = (ship, rand, round, ctx) => {
    const cloud = ctx?.force ? null : nearestOf(ctx?.zones, 'nebula', posOf(ship));
    const plan = bloomPlan(ship, rand, round, cloud);
    if (!plan) {
      if (ctx?.force) note(EVENT.noRoom);
      return false;
    }
    const mesh = jellyOf();
    const count = small ? Math.ceil(plan.n / 2) : plan.n;
    const [from, to] = bloomTints(regionAround(ship)).map((c) => hot(c, JELLY.glow));
    const turns = [];
    const colours = [];
    for (let i = 0; i < count; i++) {
      const j = plan.jellies[i];
      colours.push(new THREE.Color().copy(from).lerp(to, j.hue));
      mesh.setColorAt(i, colours[i]);
      turns.push(new THREE.Quaternion().setFromEuler(new THREE.Euler(...j.tilt)));
    }
    mesh.instanceColor.needsUpdate = true;
    const where = plan.jellies.slice(0, count).map((j) => [...j.at]);
    const mean = plan.jellies.reduce((a, j) => a + j.size, 0) / plan.jellies.length;
    const s = register('bloom', ship, [...plan.at], { plan, count, turns, colours, where, size: mean, species: 'jelly', mood: createMood(SPECIES.jelly.temper, { id: null }), seen: 0, identifiedAt: null });
    mesh.count = count;
    stepBloom(s, 0, ship); // (placed, and shown once its jelly is in, before it's first drawn)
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
      if (herdOn) stepHerd(herdOn, dt, live);
      const bloomOn = on.get('bloom');
      if (bloomOn) stepBloom(bloomOn, dt, live);
      return on.size > 0;
    },
    // a bolt from `from` to `to` this frame: a migration's member it strikes is hit (and they're
    // startled); one passing near either, or through the bloom, startles them and goes on
    hit(from, to) {
      const a = arr(from);
      const b = arr(to);
      if (!a || !b) return null;
      const herd = on.get('migration');
      if (herd)
        for (const w of herd.where) {
          if (!(w[3] > 0)) continue;
          const d = passes(a, b, w);
          if (d <= w[3] * STARTLE.herd) herd.shot = true;
          if (d <= w[3] * 0.4) return { at: new THREE.Vector3(w[0], w[1], w[2]), down: false };
        }
      const bloom = on.get('bloom');
      if (bloom && passes(a, b, bloom.plan.at) <= BLOOM.spread * STARTLE.bloom) bloom.shot = true;
      return null;
    },
    herd: () => on.get('migration')?.path ?? null,
    bloom: () => on.get('bloom')?.plan ?? null,
    mood: (kind) => on.get(kind)?.mood ?? null,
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
      gonePlay = true;
      on.clear();
      for (const m of [...[...looks.values()].flatMap((l) => [l.back, l.belly]), jelly]) {
        if (!m) continue;
        m.userData.propGone = true; // (a model still coming isn't put on it)
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
        m.dispose();
      }
      looks.clear();
      jelly = null;
    },
  };
}
