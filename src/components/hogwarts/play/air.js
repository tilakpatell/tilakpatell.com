// Flying wherever you like (the owner’s “fly with broomsticks throughout the
// grounds and stuff”): what the broom meets in the air and how you come by
// one, beside play/broom.js, which draws it and sits you on it.
//
// The air (airspaceOf): the castle’s parts stood up as solids to their
// heights and the landmarks to theirs (rules/airspace.js), the forest’s
// crowns as a floor you skim and can’t sink through (and a lone tree’s crown
// the same, where it stands: the scatter’s trees, placed as it places them),
// the boats at the jetty, the standing stones and the pitch’s towers stood up
// as the castle is, a shut gate’s leaves in the way until it opens, the lake a floor you
// skim and can’t land on, a slope too steep to stand on the same; the
// grounds’ edge a wind that turns you home, with a mist thickening in it.
// Where you land on a flat top (a wall walk, a battlemented roof) the walk
// stands you on it afterwards (standOn).
//
// The broom (createFlight): the one on the lawn by where you start is
// anyone’s (E by it); once the flying lesson is flown, it is yours, and B
// calls it to you anywhere outside and puts you on it; B again on it brings
// you gently down where you are and off. Until then the first minutes say
// how: a toast, once, pointing at the lesson. Two courses of rings hang
// over the grounds (rules/courses.js), started by flying through the first,
// timed, the best kept; three hats the wind took lie where only a broom
// gets you. Low over the water, spray off the broom.
//
//   AIR_KEYS → the code the summons answers (B, bound with the broom’s: play/broom.js’s BROOM_KEYS)
//   airspaceOf(grounds, { level }) → { solids, edge, floor(x, z, y), steep(x, z, y), standOn(x, z), stand(y), treeTop(x, z, y), step(at) }
//   createFlight({ rt, scene, house, broom, wand, walker, school, tell, space, floorAt, cards, inside, reduced, saves })
//     → { fly(), landed([x, z], yaw), nearBroom(), summon(), step(dt, input, { busy }), wings, state(), dispose() }
//   'wings' { on } as the broom becomes yours; 'course' { name, text } (null as one ends) a few times a second while one runs

import * as THREE from 'three';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { EDGE, castleSolids, landmarkSolids, roofAt } from '../rules/airspace';
import { COURSES, HATS, better, clock, found, newRun, stepRun } from '../rules/courses';
import { edgeOf, settle } from '../rules/flight';
import { CASTLE_FLOOR } from '../rules/places';
import { DOORS, PLAN, spans } from '../world/castle/plan';
import { CELL } from '../world/ground';
import { PLACED } from '../world/placed';
import { CROWN_FROM, treesIn } from '../world/scatter';
import { HALF, cover, heightAt, isWater, slopeAt } from '../world/terrain';
import { makeProp } from './props';
import { readSave, writeSave } from './school';
import { createSpellSounds } from './spellSounds';
import { BROOM_KEYS, layOf } from './broom';

export const AIR_KEYS = { broom: BROOM_KEYS.broom };
// (the keys that take a gentle landing back into your hands)
const HANDS = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC'];
const CROWNS = 15; // m: the forest’s crowns over its ground (world/canopy.js’s TALL)
const STEEP = 0.75; // rise over run past which nobody lands
const BROOM_REACH = 2.4; // m: near enough the broom on the ground to get on it
const HINT_AFTER = 50; // s outside before the first minutes’ toast
const MIST = 5; // the fog’s density deep in the edge’s wind, times what it was
const SPRAY = 3; // m over the water under which the broom throws spray
// (what the placed models stand to over their ground, and how wide, where nothing else stands them up)
const PLACED_TALL = { boat: [1.4, 1.3], 'standing-stone': [4.5, 0.9], stand: [19, 4.2] };

// The placed models a broom would fly through (play/air.js’s alone: the walk has its own colliders), as solids.
export function placedSolids(placed = PLACED, ground = heightAt) {
  return placed
    .filter((p) => PLACED_TALL[p.model])
    .map((p, i) => {
      const [tall, r] = PLACED_TALL[p.model];
      const foot = p.y ?? ground(p.at[0], p.at[1]);
      return { id: `air-${p.model}-${i}`, x: p.at[0], z: p.at[1], r: (p.r ?? r) * (p.s ?? 1), y0: -Infinity, y1: foot + tall * (p.s ?? 1) };
    });
}

// The gates’ leaves (castle/plan.js’s DOORS of kind 'gate'), each a thin box up to its height, its top moved
// below the ground while the gate stands open (gateSolids’ open(id, k), k 0…1 open).
// (a gate with no height of its own stands on the ground: the greenhouse's door)
export function gateSolids(doors = DOORS, ground = heightAt) {
  const solids = doors
    .filter((d) => d.kind === 'gate')
    .map((d) => {
      const top = (d.y ?? ground(d.at[0], d.at[1])) + d.h;
      return { id: `gate-${d.id}`, x: d.at[0], z: d.at[1], w: d.w, d: 0.6, turn: (d.faces ?? 0) + Math.PI / 2, y0: -Infinity, y1: top, top };
    });
  return {
    solids,
    open(id, k) {
      const s = solids.find((g) => g.id === `gate-${id}`);
      if (s) s.y1 = k >= 0.6 ? -Infinity : s.top;
    },
  };
}

export function airspaceOf(grounds, { level = 0 } = {}) {
  // (and the bridges’ piers and the covered bridge’s roof, which the plan’s outlines don’t give)
  const gates = gateSolids();
  const solids = [
    ...castleSolids(PLAN, { floor: CASTLE_FLOOR, ground: heightAt }),
    ...spans(PLAN),
    ...landmarkSolids(grounds.landmarks?.colliders ?? [], heightAt),
    ...placedSolids(),
    ...gates.solids,
  ];
  // (the lone trees, a ground cell’s at a time, as the scatter placed them for this tier)
  const trees = new Map();
  const treesOf = (i, j) => {
    const key = i * 64 + j;
    if (!trees.has(key)) trees.set(key, grounds.land ? treesIn(grounds.land, i, j, { tier: grounds.tier ?? 'high' }) : []);
    return trees.get(key);
  };
  // (a dozen metres round a point: the cells a crown reaching it could stand in)
  const near = (x, z, reach, fn) => {
    const at = (v) => Math.floor((v + HALF) / CELL);
    for (let i = at(x - reach); i <= at(x + reach); i++) for (let j = at(z - reach); j <= at(z + reach); j++) for (const t of treesOf(i, j)) fn(t);
  };
  // (a crown is a floor only to a rider already up in it or over it: one under it, mounting at a tree's foot
  // or flying in low, is not lifted to its top, and meets the trunk instead, below)
  const loneTop = (x, z, y = Infinity) => {
    let top = -Infinity;
    near(x, z, 12, (t) => {
      if (t.top > top && y >= t.base && (x - t.x) ** 2 + (z - t.z) ** 2 < t.r * t.r) top = t.top;
    });
    return top;
  };
  // the trunks round the rider, as solids up to their crowns' feet (kept in `solids` itself, which the broom
  // reads, swapped as the rider moves: a few dozen, never the grounds' thousands)
  const trunks = [];
  let trunksAt = null;
  const trunksNear = ([x, , z]) => {
    if (trunksAt && Math.hypot(x - trunksAt[0], z - trunksAt[1]) < 10) return;
    trunksAt = [x, z];
    for (const t of trunks) solids.splice(solids.indexOf(t), 1);
    trunks.length = 0;
    near(x, z, 30, (t) => {
      if ((x - t.x) ** 2 + (z - t.z) ** 2 < 30 * 30) trunks.push({ id: 'trunk', x: t.x, z: t.z, r: t.trunk, y0: -Infinity, y1: t.base });
    });
    solids.push(...trunks);
  };
  // (the forest’s crowns, a cell at a time: the cover’s noise is too dear to read at the flight’s every slice)
  // (as a lone tree’s: a floor only to a rider up in them or over them. One under them, mounting on the forest’s
  // floor or flying in low between the trunks, stays under them, and the trunks are the solids there)
  const crowns = new Map();
  const forestTop = (x, z, y) => {
    const key = Math.round(x / 4) * 4096 + Math.round(z / 4);
    let at = crowns.get(key);
    if (at === undefined) {
      if (crowns.size > 8192) crowns.clear();
      const h = heightAt(x, z);
      const k = Math.min(1, Math.max(0, (cover(x, z, h).forest - 0.25) / 0.45));
      at = k > 0.15 ? [h + CROWNS * k, h + CROWNS * k * CROWN_FROM] : null;
      crowns.set(key, at);
    }
    return at && y >= at[1] ? at[0] : -Infinity;
  };
  const treeTop = (x, z, y = Infinity) => Math.max(forestTop(x, z, y), loneTop(x, z, y));
  let standY = null;
  return {
    solids,
    // (a gate’s leaves out of the way as it opens: the doors read each step the broom flies)
    // (and the trunks round `at`, the rider's [x, y, z], when given)
    step(at = null) {
      if (at) trunksNear(at);
      if (grounds.doors?.state) for (const g of gates.solids) gates.open(g.id.slice(5), grounds.doors.state(g.id.slice(5)) ?? 0);
    },
    edge: EDGE,
    treeTop,
    // (with no height, as the broom's mount asks: from where you stand, so the crowns over you are not your floor)
    floor: (x, z, y) => {
      const g = grounds.groundAt(x, z, y);
      return Math.max(g, level + 0.2, treeTop(x, z, y ?? g));
    },
    // (and the crowns no place to land only for a rider up in them: under them, the forest's floor is)
    steep: (x, z, y) => isWater(x, z) || treeTop(x, z, y) > -Infinity || slopeAt(x, z, 1.5) > STEEP,
    // (where the walk stands after a landing on a flat top: that top, while you’re on it)
    standOn: (x, z) => (standY == null ? null : roofAt(solids, x, z, standY)),
    stand(y) {
      standY = y;
    },
  };
}

// the rings: one draw for every ring of every course, the next one lit
function createRings(scene) {
  const all = COURSES.flatMap((c) => c.rings.map((g, i) => ({ course: c.id, i, g })));
  const geo = new THREE.TorusGeometry(1, 0.07, 8, 48);
  const mat = new MeshBasicNodeMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, all.length);
  mesh.name = 'hogwarts-air-rings';
  mesh.frustumCulled = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  all.forEach(({ g }, k) => {
    q.setFromAxisAngle(up, g.yaw);
    m.compose(new THREE.Vector3(...g.p), q, s.setScalar(g.r));
    mesh.setMatrixAt(k, m);
  });
  const lit = new THREE.Color(1, 0.8, 0.35);
  const start = new THREE.Color(0.85, 0.62, 0.25);
  const waiting = new THREE.Color(0.32, 0.25, 0.12);
  let was = '';
  const show = (run) => {
    const key = `${run.id}:${run.next}`;
    if (key === was) return;
    was = key;
    all.forEach(({ course, i }, k) => mesh.setColorAt(k, run.id ? (course === run.id && i === run.next ? lit : waiting) : i === 0 ? start : waiting));
    mesh.instanceColor.needsUpdate = true;
  };
  show(newRun());
  mesh.visible = false;
  scene.add(mesh);
  return {
    mesh,
    show,
    dispose() {
      scene.remove(mesh);
      geo.dispose();
      mat.dispose();
    },
  };
}

// the hats: one draw for the three, a hat that’s found shrunk to nothing
function createHats(scene, house, rt) {
  const prop = makeProp('hat', { house, rt });
  let src = null;
  prop.traverse((o) => {
    if (o.isMesh && !src) src = o;
  });
  const mesh = new THREE.InstancedMesh(src.geometry, src.material, HATS.length);
  mesh.name = 'hogwarts-air-hats';
  mesh.castShadow = true;
  const at = HATS.map((h) => [h.at[0], (h.y ?? heightAt(h.at[0], h.at[1])) + h.lift, h.at[1]]);
  const m = new THREE.Matrix4();
  const set = (found) => {
    HATS.forEach((h, k) => {
      const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, k * 2.1, 0.2));
      m.compose(new THREE.Vector3(...at[k]), tilt, new THREE.Vector3().setScalar(found.includes(h.id) ? 0 : 1));
      mesh.setMatrixAt(k, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };
  scene.add(mesh);
  return {
    mesh,
    at,
    set,
    dispose() {
      scene.remove(mesh);
      src.geometry.dispose();
    },
  };
}

export function createFlight({ rt, scene, house, broom, wand, walker, school, tell, space, floorAt, cards = null, inside = () => false, reduced = false, saves = rt?.saves ?? null }) {
  const sounds = createSpellSounds(rt);
  const rings = createRings(scene);
  const hats = createHats(scene, house, rt);
  let air = readSave(saves).air ?? {};
  const keep = (patch) => {
    air = { ...air, ...patch };
    writeSave(saves, { air });
  };
  hats.set(air.hats ?? []);

  // the broom is yours once the flying lesson is flown (kept, so a new year doesn’t take it back)
  const flown = () => Boolean(school.view?.()?.list?.find?.((q) => q.id === 'flying')?.done);
  let wings = Boolean(air.wings) || flown();
  let toldWings = null;
  const sayWings = () => {
    if (toldWings === wings) return;
    toldWings = wings;
    tell('wings', { on: wings });
  };

  const broomThing = () => wand.things.get('broom');
  const nearBroom = () => {
    const th = broomThing();
    if (!th || broom.riding || th.held || th.gone || inside()) return false;
    const p = th.object.position;
    return Math.hypot(p.x - walker.state.x, p.z - walker.state.z) <= BROOM_REACH;
  };
  let settling = false;
  // up: the broom that lies by you (or `from`, one a lesson holds out) comes to your hand, and the
  // lawn's, called from further off, flies to you from where it lay
  const fly = (from = null) => {
    if (broom.riding || inside()) return;
    const th = broomThing();
    const comes = from?.isObject3D ? from : th && !th.gone && !th.held ? th.object : null;
    broom.mount([walker.state.x, walker.state.z], walker.state.yaw, comes);
    if (th) {
      th.object.visible = false;
      th.gone = true;
    }
    settling = false;
    space.stand(null);
    tell('broom', { riding: true });
    tell('toast', { text: wings ? 'W to go, A and D to bank, Space up, C down, Shift flat out. B to come down.' : 'W to go, A and D to bank, Space up, C down, Shift flat out.' });
  };
  // down again: off you get where you came down (a roof’s top, a wall walk), and the broom lies at your feet
  const landed = ([x, z], yaw) => {
    const y = broom.landedY ?? floorAt(x, z);
    space.stand(y);
    walker.place([x, z], yaw);
    settling = false;
    const th = broomThing();
    if (th) {
      // (where the broom you got off was laid: play/broom.js's layOf)
      const lay = layOf([x, y, z], yaw);
      th.object.position.fromArray(lay.p);
      th.object.rotation.set(0, lay.yaw, 0);
      th.object.visible = true;
      th.gone = false;
    }
    tell('broom', { riding: false });
  };

  // B: your broom to your hand and you on it, or, on it, gently down and off
  const summon = () => {
    if (inside()) return false;
    if (broom.riding) {
      settling = !settling;
      if (!settling) broom.drive(null);
      return true;
    }
    if (!wings) {
      tell('toast', { text: nearBroom() ? 'E to fly the broom at your feet. Yours to call comes with the flying lesson.' : 'Not yours yet: the flying lesson first (Menu, The flying lesson).' });
      return false;
    }
    sounds.whoosh?.(0.6);
    fly();
    return true;
  };

  let run = newRun();
  let best = air.best ?? {};
  let from = null;
  let toldCourse = 0;
  let outside = 0;
  let poll = 0;
  let fogBase = null;
  let fogSet = null;
  const name = (id) => COURSES.find((c) => c.id === id)?.name ?? id;

  const courseStep = (dt, rider) => {
    const to = rider ? rider.p : null;
    if (!to || !from) {
      from = to ? [...to] : null;
      if (!to && run.id) {
        run = newRun();
        tell('course', null);
      }
      return;
    }
    const out = stepRun(run, from, to, dt);
    from = [...to];
    run = out.run;
    if (out.what === 'start') {
      sounds.notes?.();
      tell('toast', { text: `${name(out.id)}: through the rings in order, the next one lit.` });
    } else if (out.what === 'ring') sounds.hit?.('back');
    else if (out.what === 'done') {
      const was = best[out.id];
      const beat = better(was, out.time);
      if (beat) {
        best = { ...best, [out.id]: Math.round(out.time * 10) / 10 };
        keep({ best });
      }
      sounds.notes?.();
      tell('toast', { text: `${name(out.id)} in ${clock(out.time)}.${beat ? (was ? ' Your best yet.' : '') : ` Your best is ${clock(was)}.`}` });
      tell('achievement', { id: out.id === 'lake' ? 'hp-lake-run' : 'hp-towers' });
      tell('course', null);
    } else if (out.what === 'lost') {
      tell('toast', { text: `${name(out.id)}: given up.` });
      tell('course', null);
    }
    rings.show(run);
    if (run.id && (toldCourse += dt) > 0.25) {
      toldCourse = 0;
      const c = COURSES.find((k) => k.id === run.id);
      tell('course', { name: c.name, text: `${c.name} · ring ${run.next + 1} of ${c.rings.length} · ${clock(run.t)}${best[run.id] ? ` · best ${clock(best[run.id])}` : ''}` });
    }
  };

  const hatStep = (p) => {
    const got = air.hats ?? [];
    HATS.forEach((h, k) => {
      if (got.includes(h.id) || !found(hats.at[k], p)) return;
      const now = [...got, h.id];
      keep({ hats: now });
      hats.set(now);
      sounds.notes?.();
      tell('toast', { text: now.length < HATS.length ? `A first-year’s hat, blown up onto ${h.where}. ${now.length} of ${HATS.length}.` : `The last of the three hats, off ${h.where}. Their owners will be glad.` });
      if (now.length === HATS.length) tell('achievement', { id: 'hp-hats' });
    });
  };

  // spray off the broom, low and fast over the water
  const spray = (r) => {
    if (!cards || reduced || r.spd < 8 || !isWater(r.p[0], r.p[2]) || r.p[1] > SPRAY) return;
    const n = Math.random() < (r.spd / 25) * 0.9 ? 2 : 1;
    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    for (let i = 0; i < n; i++) {
      const side = (Math.random() - 0.5) * 1.4;
      cards.spawn({ p: [r.p[0] - fx * 1.2 + fz * side, 0.15, r.p[2] - fz * 1.2 - fx * side], v: [-fx * r.spd * 0.15 + fz * side * 2, 1.6 + Math.random() * 1.8, -fz * r.spd * 0.15 - fx * side * 2], life: 0.9, size: 0.06, grow: 0.12, colour: new THREE.Color(0.75, 0.82, 0.88), drag: 1.2, rise: -3 });
    }
  };

  // the mist in the edge’s wind: the grounds’ fog thickened (its own density read back whenever the grounds set it)
  const mist = (k) => {
    const fog = scene.fog;
    if (!fog) return;
    if (fogSet == null || Math.abs(fog.density - fogSet) > 1e-9) fogBase = fog.density;
    fogSet = fogBase * (1 + MIST * k * k);
    fog.density = fogSet;
  };

  return {
    fly,
    landed,
    nearBroom,
    summon,
    get wings() {
      return wings;
    },
    step(dt, input, { busy = false } = {}) {
      const indoors = Boolean(inside());
      if (broom.riding) space.step?.(broom.rider.p);
      // (the broom’s yours once the lesson’s done: looked at now and then, not every frame)
      if ((poll -= dt) <= 0) {
        poll = 1;
        if (!wings && flown()) {
          wings = true;
          keep({ wings: true });
          tell('toast', { text: 'The broom’s yours now: B calls it to you, anywhere outside.' });
        }
        sayWings();
      }
      if (!indoors && !busy && AIR_KEYS.broom.some((c) => input?.pressed?.has?.(c))) summon();
      // (a gentle landing, until a key takes it back)
      if (settling && broom.riding) {
        if (HANDS.some((c) => input?.keys?.has?.(c))) {
          settling = false;
          broom.drive(null);
        } else {
          const r = broom.rider;
          broom.drive(settle(r, r.p[1] - space.floor(r.p[0], r.p[2], r.p[1])));
        }
      } else if (settling) settling = false;
      const r = broom.riding ? broom.rider : null;
      courseStep(dt, indoors ? null : r);
      rings.mesh.visible = !indoors && wings;
      hats.mesh.visible = !indoors;
      if (!indoors) hatStep(r ? r.p : [walker.state.x, floorAt(walker.state.x, walker.state.z) + 1, walker.state.z]);
      if (r) spray(r);
      if (!indoors) mist(r ? edgeOf([r.p[0], r.p[2]], EDGE) : 0);
      // (the first minutes: once, outside a while and no broom of your own yet, say how to come by one)
      if (!indoors && !busy && !wings && !air.told && (outside += dt) > HINT_AFTER) {
        keep({ told: true });
        tell('toast', { text: 'You can fly here: the flying lesson (Menu) makes a broom yours, and then B calls it anywhere outside.' });
      }
    },
    state: () => ({ wings, run: { ...run }, best: { ...best }, hats: [...(air.hats ?? [])], settling, stand: space.standOn(walker.state.x, walker.state.z) }),
    dispose() {
      rings.dispose();
      hats.dispose();
      sounds.dispose?.();
    },
  };
}
