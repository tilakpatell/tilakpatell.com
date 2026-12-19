// Hunters: the ones who come after you. Fly with Luke or Han and it's the
// Empire (TIE fighters in twos and threes, interceptors, and now and then
// Vader himself in his TIE Advanced, who takes some stopping); fly with Rick
// and it's the Galactic Federation's patrol fighters, or the Council of
// Ricks, out of their portals in their own cruisers, wanting their Rick back.
//
// How they fly and fight is hunterRules.js's (plain rules, tested): a pack
// arrives behind you (or ahead, an ambush; or, for the Council, out of
// portals round you) and makes attack runs, a few at a time, each swinging
// out, turning and coming at you, firing when it has you in its sights
// (leading you a little: a cloud of lasers, not a wall), screaming past and
// swinging out again; the quick ones sometimes sit on your tail. They bank
// into their turns, keep clear of each other and steer round the planets
// (which are cover: a laser stops at one). Shoot them down (the tougher
// ones take a few hits), or outrun them: far enough away for long enough
// and they give up and peel away, flying off out of sight (nobody just
// vanishes). Lasers that hit you are the scene's to count against your
// shields. This file is the drawing: each one's model, and the lasers.
//
// A hunter can also be sent after something else (`prey`, a distress call:
// pirates on a freighter), and it shoots at that instead until you deal with
// it, or turns on you if you shoot at it.
//
// createHunters(parent, { small, fleet, factions, kinds, solids, engines, wells, detail, camera }) → { pack(faction, ship, { prey, size, ace, from, ahead, interdict, heat, first }) → points,
//   update(dt, t, ship, draw) → events,
//   hit(from, to, damage) → hit or null, bolts() → the bolts in flight ({ at, colour }), damage(id, n) → hit or null (a hit
//   another pilot's shot made, told to you), pull(at, r, speed, secs, daze),
//   breakOff() and swallow(at, r) (the crews' ship powers: hunterRules.js's,
//   as they are; a ship handed to update may be a `ghost`, or carry a
//   `magnet`), clear(), dispose(), count,
//   active, wire() (the ones in the fight, for the other pilots to see),
//   targets: the ones still after you (or their prey), for the guns to lock
//   on to: [{ id, at, vel, size, kind, hp, hpMax, faction, threat }] (targeting.js;
//   threat is 1 for one on an attack run at you),
//   bodies: the ones in the fight as shipHits.js's bodies (a rammer is not
//   one: its own burst on you stands), a ram taken as damage(id, punch) and
//   knocking it off its line (the law's knock) }
// A hurt one trails smoke from where it was last hit and burns under a
// quarter (lib/three/fx/hurtSmoke.js, at `detail`'s cost, sorted from `camera`).
// `solids` is what they fly round: ship.js's, or a function giving them (the
// galaxy's change from system to system).
// One that comes in where you can see it (`ahead`, or waiting `at` a lane's
// end: the rules' `jump`) drops out of hyperspace there, long, behind its
// place and flashing (./arrive.js, ./arriveFx.js), never there in a frame.
// A pack sent in `ahead` drops in ahead of you (an ambush on the way
// somewhere) and one that `interdict`s says so in its 'hunted' event: the
// scene holds the pulse drive down while it's on you. `heat` (the trouble
// you've made lately) brings more of them, and the ace more often; the
// `first` pack of a visit is a small one.
//
// Events: { type: 'hunted', faction, kinds, prey, interdict }, { type: 'shot', faction, kind },
// { type: 'stage', id, kind, faction, stage, of, summon } (an ace hurt into
// its next stage: hunterRules.js's `stage`),
// (one fired at you), { type: 'laser', damage, from } (and hit), { type:
// 'escaped', faction } and { type: 'cleared', faction, rescued } (rescued:
// they were after someone else, and you saw them off).
// Everything is in `parent`'s space (the map's).

import * as THREE from 'three';
import { boltGeometry, boltMaterials } from '../../lib/three/bolts';
import { knock } from '../../lib/combat/contact';
import { hyperIn, hyperOut } from './arrive';
import { createJumpFlashes } from './arriveFx';
import { packSkill } from './difficulty';
import { createFleet } from './glbFleet';
import { FACTIONS, HUNTER_KINDS, LASER, NAMES, createHunt, hasTrait } from './hunterRules';
import { fallShape } from './wellFall';
import { scorchScars } from '../../lib/three/castMarks';
import { hurtOf } from '../../lib/three/fx/hurtLook';
import { createHurtSmoke } from '../../lib/three/fx/hurtSmoke';
import { createWreckage } from '../../lib/three/fx/wreckage';
import { breakOf, hullMass } from '../../lib/combat/flight/breakup';
import { HULLS, MAP_METRE } from '../../data/hulls';
import { partsOf } from '../../lib/combat/shipParts';

export { FACTIONS, HUNTER_KINDS, NAMES };

// (`factions` and `kinds` are these, unless another map brings its own: the
// galaxy's Separatists and the Imperial remnant, galaxy/hunted.js)
// `cast`: the living cast's (spaceCast.js's createSpaceCast): who each one
// is; a pack after you brings back whoever of its faction got away from you
// with cause, its scorch drawn on its model, its name on the lock
const ION_LIGHT = [1.2, 3.2, 6.5];
const MISSILE_LIGHT = [6.5, 3.4, 1.2];
const DECOY_LIGHT = [8.5, 5.2, 1.8];

const modelPending = (m) => Boolean(m?.waiting || m?.group?.children?.[0]?.userData?.preparing);

const fDir = new THREE.Vector3();
const rDir = new THREE.Vector3();
const uDir = new THREE.Vector3();
const bMat = new THREE.Matrix4();
const turnQ = new THREE.Quaternion();
const rollQ = new THREE.Quaternion();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const CHAR_COLOR = new THREE.Color(0.12, 0.11, 0.1);
function orientAlong(obj, vel, bank, view) {
  const spSq = vel.x * vel.x + vel.y * vel.y + vel.z * vel.z;
  if (spSq <= 1e-6) return;
  fDir.set(vel.x, vel.y, vel.z).multiplyScalar(1 / Math.sqrt(spSq));
  if (!view.up) {
    view.up = new THREE.Vector3(0, 1, 0);
    if (Math.abs(fDir.y) > 0.99) view.up.set(0, 0, 1);
  }
  if (view.prevFwd) {
    const d = Math.max(-1, Math.min(1, view.prevFwd.dot(fDir)));
    if (d < 0.999999 && d > -0.999999) view.up.applyQuaternion(turnQ.setFromUnitVectors(view.prevFwd, fDir));
    else if (d <= -0.999999) view.up.negate();
  }
  view.up.addScaledVector(fDir, -view.up.dot(fDir));
  if (view.up.lengthSq() < 1e-6) {
    view.up.set(Math.abs(fDir.y) < 0.9 ? 0 : 1, Math.abs(fDir.y) < 0.9 ? 1 : 0, 0);
    view.up.addScaledVector(fDir, -view.up.dot(fDir));
  }
  view.up.normalize();
  (view.prevFwd ??= new THREE.Vector3()).copy(fDir);
  rDir.crossVectors(view.up, fDir).normalize();
  uDir.crossVectors(fDir, rDir).normalize();
  obj.quaternion.setFromRotationMatrix(bMat.makeBasis(rDir, uDir, fDir));
  if (bank) obj.quaternion.multiply(rollQ.setFromAxisAngle(Z_AXIS, -bank));
}

// WebGL-safe scorch tint on a cloned PBR material (avoids castLookNodes' NodeMaterial
// and avoids mid-flight shader recompiles or extra GLSL sites).
function scorchMaterial(material, scars, box) {
  const m = material.clone();
  const k = Math.min(0.45, scars.reduce((s, x) => s + (x.width || 0.12), 0) * 0.55);
  if (m.color?.isColor) m.color.lerp(CHAR_COLOR, k);
  if (typeof m.roughness === 'number') m.roughness = Math.min(1, m.roughness + k * 0.35);
  if (typeof m.metalness === 'number') m.metalness = m.metalness * (1 - k * 0.3);
  m.userData.castScorch = { scars, darken: k, box: box ?? null };
  return m;
}

export function createHunters(parent, { small = false, fleet = createFleet(), factions = FACTIONS, kinds = HUNTER_KINDS, solids = [], engines = null, hulls = null, graze = false, zones = false, wells = null, cast = null, detail = 'high', camera = null } = {}) {
  // (`hulls`: galaxy/hulls.js's, the hunters' hit shapes for your shots: asked for as a pack comes)
  const hunt = createHunt({ factions, kinds, solids, lasers: small ? 16 : 28, hulls, graze, zones, wells });
  const pool = {}; // kind → models not in use
  let difficulty = null; // (set: the `difficulty` below)
  const shown = new Set(); // the hunters with a model out
  const jumping = new Map(); // hunter → seconds since it dropped out of hyperspace, while it's coming in
  const leaving = new Map(); // hunter → { age, view, kind, pos, way, speed, size }
  let undrawn = 0; // the seconds of steps stepped but not drawn (update's `draw`), for the next drawn one
  const flashes = createJumpFlashes(parent, { most: 6 });
  // a hurt one's smoke and fire, from where it was last hit (lib/three/fx/hurtSmoke.js): its health read from
  // the rules (h.hp / h.type.hp, or the damage contract's systems once a hunter carries them), kept nowhere here
  const smoke = createHurtSmoke(parent, { level: detail });
  // one shot down comes apart (lib/combat/flight/breakup.js, the crash design's §2): the parts `shed` picks leave as
  // pieces with its way and its turn, drawn by lib/three/fx/wreckage.js as the wreckage models, burning through its
  // smoke; a kind the parts table has no row for goes up as it always did
  const wreck = createWreckage(parent, { level: detail, smoke });
  const wq = [0, 0, 0, 1];
  const wv = new THREE.Vector3();
  const wi = new THREE.Quaternion();
  // a hunter's mass from its true length (breakup.js's hullMass); one with no row, from the length it flies at
  const massOf = (h) => hullMass(HULLS[drawnAs(h.kind)]?.metres ?? h.type.size / MAP_METRE);
  // `blow` the killing hit's damage, `at` where it struck (the map's space) when known: how it dies, what it
  // sheds and how hard follow from them (breakOf), seeded by the hunter so it plays the same for everyone
  const breakUp = (h, blow = 1, at = null) => {
    const row = partsOf(h.kind) ?? partsOf(drawnAs(h.kind));
    const g = h.view?.group;
    if (!row || !g || !g.visible) return;
    const size = h.type.size;
    const ship = {
      at: (l) => (wv.set(l[0] * size, l[1] * size, l[2] * size).applyQuaternion(g.quaternion), [h.pos.x + wv.x, h.pos.y + wv.y, h.pos.z + wv.z]),
      way: (d) => (wv.set(d[0], d[1], d[2]).applyQuaternion(g.quaternion).normalize(), [wv.x, wv.y, wv.z]),
      vel: [h.vel.x, h.vel.y, h.vel.z],
      spin: h.view.spin ?? [0, 0, 0],
      metres: size,
      perMetre: MAP_METRE,
      mass: massOf(h),
    };
    // where it was struck, in the hull's unit frame
    let from = null;
    if (at && size > 0) {
      wv.set(at.x - h.pos.x, at.y - h.pos.y, at.z - h.pos.z).applyQuaternion(wi.copy(g.quaternion).invert()).multiplyScalar(1 / size);
      if (wv.lengthSq() > 1e-8) from = [wv.x, wv.y, wv.z];
    }
    g.quaternion.toArray(wq);
    const drawn = drawnAs(h.kind);
    const { pieces } = breakOf(row, ship, { hull: h.type.hp ?? 1, blow, from, seed: h.id });
    for (const piece of pieces) wreck.add(piece, { q: wq, key: `${h.id}:${piece.id}`, ship: drawn, source: g, size });
  };
  const smokeAt = new THREE.Vector3();
  const hitAt = (h, at) => {
    const m = h?.view;
    if (!m?.size || !at) return;
    m.group.updateWorldMatrix(true, false);
    m.group.worldToLocal(parent.localToWorld(smokeAt.set(at.x, at.y, at.z)));
    h.smokeSite = [(2 * smokeAt.x) / m.size.x, (2 * smokeAt.y) / m.size.y, (2 * smokeAt.z) / m.size.z].map((v) => Math.max(-1, Math.min(1, v)));
  };
  const pose = { k: 1, width: 1, length: 1, back: 0, flash: 0 }; // (hyperIn's, filled in place)
  const outPose = { k: 1, width: 1, length: 1, ahead: 0, flash: 0, gone: false }; // (hyperOut's)
  const way = new THREE.Vector3();
  const laserGeo = boltGeometry(0.009, LASER.length); // (lib/three/bolts: a hot core in its own glow)
  const laserMats = Object.fromEntries(
    Object.entries(factions).map(([id, f]) => [id, boltMaterials(new THREE.Color(...f.laser))]),
  );
  const firstMat = laserMats.empire ?? Object.values(laserMats)[0];
  // an ion bolt is the ion cannons' pale blue, a missile's a hot white-orange, whoever fired it
  const ionMat = boltMaterials(new THREE.Color(...ION_LIGHT));
  const missileMat = boltMaterials(new THREE.Color(...MISSILE_LIGHT));
  const decoyMat = boltMaterials(new THREE.Color(...DECOY_LIGHT));
  const beams = hunt.lasers.map(() => {
    const m = new THREE.Mesh(laserGeo, firstMat);
    m.visible = false;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  });
  const decoys = Array.from({ length: 4 }, () => {
    const m = new THREE.Mesh(laserGeo, decoyMat);
    m.visible = false;
    m.frustumCulled = false;
    parent.add(m);
    return m;
  });

  const drawnAs = (kind) => kinds[kind]?.model ?? kind; // (a kind with no model of its own is drawn as another's)
  const take = (kind) => {
    const drawn = drawnAs(kind);
    // a built stand-in waiting in the pool gives way once the model is here
    if (fleet.loaded(drawn) && pool[kind]?.length && !pool[kind][pool[kind].length - 1].model) for (const m of pool[kind].splice(0)) drop(m);
    const model = pool[kind]?.pop() ?? fleet.make(drawn);
    model.fit ??= 1 / Math.max(model.size?.x ?? 1, model.size?.y ?? 1, model.size?.z ?? 1);
    model.up = null;
    model.prevFwd = null;
    // (its engines (engines.js), once: lit while it's out)
    if (engines && !model.engine) model.engine = engines.add(drawn, model.group, { list: model.jets?.length ? model.jets : null, size: model.size });
    parent.add(model.group);
    return model;
  };
  const drop = (model) => {
    engines?.remove(model.engine);
    model.dispose();
  };
  // a returner's marks as scorch on its own copy of its model's materials,
  // given back as it leaves (the pool's models share their template's)
  const scorch = (h) => {
    const scars = scorchScars(h.cast?.scorch);
    if (!scars.length || !h.view) return;
    h.view.group.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material) || o.userData.castWas) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      o.userData.castWas = o.material;
      o.material = scorchMaterial(o.material, scars, o.geometry.boundingBox);
    });
    h.view.scorched = true;
  };
  const unscorch = (view) => {
    if (!view?.scorched) return;
    view.group.traverse((o) => {
      if (!o.userData.castWas) return;
      o.material.dispose();
      o.material = o.userData.castWas;
      delete o.userData.castWas;
    });
    view.scorched = false;
  };
  const releaseView = (kind, view) => {
    unscorch(view);
    view.up = null;
    view.prevFwd = null;
    view.group.removeFromParent();
    view.group.visible = true; // (one hidden as it went, shown when it's next out)
    (pool[kind] ??= []).push(view);
  };
  const give = (h) => {
    smoke.forget(h.id); // (its smoke stays where it was left, and thins out)
    h.smokeSite = null;
    if (!h.view) return;
    releaseView(h.kind, h.view);
    h.view = null;
    shown.delete(h);
    jumping.delete(h);
  };
  const startLeave = (h) => {
    smoke.forget(h.id);
    h.smokeSite = null;
    const view = h.view;
    h.view = null;
    shown.delete(h);
    jumping.delete(h);
    if (!view) return;
    const sp = Math.hypot(h.vel.x, h.vel.y, h.vel.z);
    const dir = sp > 1e-6 ? new THREE.Vector3(h.vel.x / sp, h.vel.y / sp, h.vel.z / sp) : new THREE.Vector3(0, 0, 1).applyQuaternion(view.group.quaternion);
    leaving.set(h, { age: 0, view, kind: h.kind, pos: { x: h.pos.x, y: h.pos.y, z: h.pos.z }, way: dir, speed: sp, size: h.type.size });
  };
  // one flying its built stand-in, its model come since: the model takes over
  // where it is (the stand-in is not wanted again, so it goes, not to the pool)
  const swap = (h) => {
    const prevUp = h.view.up;
    const prevFwd = h.view.prevFwd;
    unscorch(h.view);
    h.view.group.removeFromParent();
    drop(h.view);
    h.view = take(h.kind);
    h.view.up = prevUp;
    h.view.prevFwd = prevFwd;
    h.view.group.position.set(h.pos.x, h.pos.y, h.pos.z);
    h.view.group.visible = false;
    scorch(h);
    if (h.jump || jumping.has(h)) jumping.set(h, 0);
  };
  const look = new THREE.Vector3();
  const answer = (r, blow = 1) => {
    if (!r) return null;
    if (r.down) {
      breakUp(r.hunter, blow, r.at);
      give(r.hunter);
    } else hitAt(r.hunter, r.at);
    // (normal: the way the plating it met faces, where the hit was on its hull)
    return { id: r.id, kind: r.kind, at: new THREE.Vector3(r.at.x, r.at.y, r.at.z), size: r.size, down: r.down, on: r.down ? null : (r.hunter.view?.group ?? null), faction: r.hunter.pack.faction, prey: Boolean(r.hunter.pack.prey && !r.hunter.pack.angry), ...(r.normal ? { normal: new THREE.Vector3(r.normal[0], r.normal[1], r.normal[2]) } : null), ...(r.zone ? { zone: r.zone, crit: r.crit } : null) };
  };
  // something else they're after, as the rules read it: where it is, the
  // way it's pointing, and whether it's still there
  const preyOf = (o) =>
    o && {
      at: o.position,
      alive: () => Boolean(o.parent),
      dir: (out) => {
        look.set(0, 0, 1).applyQuaternion(o.quaternion);
        out[0] = look.x;
        out[1] = look.y;
        out[2] = look.z;
      },
    };

  return {
    // a pack of hunters after you (or after `prey`: an Object3D, something
    // else, e.g. a freighter in distress). Returns the points they came in
    // at (the scene opens a portal or flashes a jump at each)
    // how hard the fight is, set: a function giving difficulty.js's numbers
    // now (the setting can change mid-flight): every pack sent flies at its
    // skill (a tier better now and then, the hotter it is) and comes its
    // size more, unless the pack's own `skill` or `more` says otherwise
    get difficulty() {
      return difficulty;
    },
    set difficulty(fn) {
      difficulty = fn ?? null;
    },

    pack(faction, ship, opts = {}) {
      const d = difficulty?.() ?? null;
      if (d?.pressure) hunt.tune(d.pressure); // (when a shot at you may land: the level's hit budget)
      const skill = opts.skill !== undefined ? opts.skill : d ? packSkill(d.skill, { heat: opts.heat ?? 0, promote: d.promote }) : null;
      const more = opts.more ?? (d ? d.size : 0);
      // (one of this faction that got away from you, with cause, comes along: not after someone else)
      const back = cast && !opts.prey ? cast.due(faction) : null;
      const members = hunt.pack(faction, ship, { ...opts, skill, more, prey: preyOf(opts.prey ?? null), ...(back ? { bring: [back.kind] } : null) });
      cast?.join(members, faction, back);
      // (their models, the ones that are models and not here yet: nothing else
      // asks for a hunter's, and a kind flies as its built one until it comes)
      const drawnKinds = [...new Set(members.map((h) => drawnAs(h.kind)))];
      fleet.want?.(drawnKinds);
      for (const kind of drawnKinds) wreck.warm?.(kind);
      hulls?.want([...new Set(members.flatMap((h) => [`hunter/${drawnAs(h.kind)}`, drawnAs(h.kind)]))]);
      for (const h of members) {
        h.view = take(h.kind);
        h.view.group.position.set(h.pos.x, h.pos.y, h.pos.z);
        h.view.group.visible = false;
        scorch(h);
        shown.add(h);
        if (h.jump) jumping.set(h, 0);
      }
      return members.map((h) => new THREE.Vector3(h.pos.x, h.pos.y, h.pos.z));
    },

    // ship: yours ({ x, y, z, heading, pitch, speed, vy }) or null (not
    // flying: they all leave)
    // (`draw` false: the rules stepped and the models left as they are, a
    // slow frame's steps but its last: the scene's fightSteps)
    update(dt, t, ship, draw = true) {
      const events = hunt.update(dt, ship);
      const fledIds = new Set();
      for (const e of events) if (e.type === 'fled') fledIds.add(e.id);
      if (!draw) return (undrawn += dt), events;
      // (what the drawing ages by: this step's, and the steps' before it that weren't drawn)
      const drawnDt = dt + undrawn;
      undrawn = 0;
      // (lookAt takes a point in the world, and the map turns under the
      // camera: each point is the map's, carried into the world first)
      parent.updateWorldMatrix(true, false);
      // the ones that have gone (flown off, or shot down by someone else)
      for (const h of [...shown]) {
        if (h.alive) continue;
        if (ship && fledIds.has(h.id)) startLeave(h);
        else give(h);
      }
      for (const [h, lv] of [...leaving]) {
        lv.age += drawnDt;
        hyperOut(lv.age, outPose);
        if (outPose.gone) {
          releaseView(lv.kind, lv.view);
          leaving.delete(h);
          continue;
        }
        lv.pos.x += lv.way.x * lv.speed * drawnDt;
        lv.pos.y += lv.way.y * lv.speed * drawnDt;
        lv.pos.z += lv.way.z * lv.speed * drawnDt;
        const g = lv.view.group;
        const base = lv.size * lv.view.fit;
        g.position.set(lv.pos.x, lv.pos.y, lv.pos.z).addScaledVector(way.copy(lv.way), outPose.ahead * lv.size);
        g.scale.set(base * outPose.width, base * outPose.width, base * outPose.length);
        g.visible = !modelPending(lv.view);
        if (g.visible && outPose.flash > 0.01) flashes.show(lv, g.position, lv.size * 2.2, outPose.flash);
        lv.view.update(t);
      }
      for (const h of hunt.live) {
        // (the moment its model is here, as the galaxy's slots swap theirs: galaxy/models.js)
        if (h.view && !h.view.model && fleet.loaded(drawnAs(h.kind))) swap(h);
        const g = h.view?.group;
        if (!g) continue;
        const pending = modelPending(h.view);
        g.position.set(h.pos.x, h.pos.y, h.pos.z);
        const { x, y, z } = h.vel;
        orientAlong(g, h.vel, h.bank, h.view);
        // (its spin, radians a second, from how far its drawn turn moved since the last frame: what its pieces keep)
        if (h.view.q0 && drawnDt > 0) {
          wi.copy(h.view.q0).invert().premultiply(g.quaternion);
          const w = wi.w < 0 ? -1 : 1;
          const half = Math.acos(Math.min(1, Math.abs(wi.w)));
          const k = half > 1e-6 ? (2 * half * w) / Math.sin(half) / drawnDt : 0;
          h.view.spin = [wi.x * k, wi.y * k, wi.z * k];
        }
        (h.view.q0 ??= new THREE.Quaternion()).copy(g.quaternion);
        g.scale.setScalar(h.type.size * h.view.fit * Math.max(0.001, h.grow));
        // (falling into a black hole: drawn out along its nose, and smaller as it fades at the horizon, wellFall.js)
        const fall = fallShape(h.falling);
        if (fall) g.scale.multiplyScalar(fall.shrink).multiply(look.set(1, 1, fall.stretch));
        // (out of hyperspace: long along its way and behind its place, flashing, then as it is)
        if (pending) {
          g.scale.setScalar(0);
          g.visible = false;
        } else {
          if (jumping.has(h)) {
            const age = jumping.get(h) + drawnDt;
            hyperIn(age, pose);
            const size = h.type.size;
            g.scale.multiply(look.set(pose.width, pose.width, pose.length));
            const sp = Math.sqrt(x * x + y * y + z * z);
            if (sp > 1e-6) g.position.addScaledVector(way.set(x / sp, y / sp, z / sp), -pose.back * size);
            flashes.show(h, g.position, size * 2.2, pose.flash);
            if (pose.k >= 1) jumping.delete(h);
            else jumping.set(h, age);
          }
          g.visible = !(h.hidden > 0); // (a flicker, hit: gone from sight a moment)
        }
        // its engines with how fast it's going, flaring past its cruising pace
        if (h.view.engine) {
          const k = Math.sqrt(x * x + y * y + z * z) / (h.type.speed || 8);
          engines.set(h.view.engine, { throttle: Math.min(1, k), boost: Math.max(0, Math.min(1, (k - 0.85) * 4)) });
        }
        h.view.update(t);
        // hurt: smoke from where it was hit, thickening as it weakens, burning under a quarter
        if (h.hp < h.type.hp && g.visible && !jumping.has(h) && !h.falling && h.view.size) smoke.feed(h.id, g, h.view.size, hurtOf(h.systems ?? h.hp / h.type.hp), drawnDt, { seed: h.id, sites: h.smokeSite ? { hull: h.smokeSite } : null });
      }
      wreck.update(drawnDt);
      smoke.step(drawnDt, typeof camera === 'function' ? camera() : camera);
      flashes.sweep();
      hunt.lasers.forEach((l, i) => {
        const m = beams[i];
        m.visible = l.on;
        if (!l.on) return;
        m.position.set(l.x, l.y, l.z);
        m.material = l.ion ? ionMat : l.missile ? missileMat : (laserMats[l.faction] ?? firstMat);
        // (a bomb is a fat slow ball of light, not a bolt; a missile a short thick streak)
        if (l.bomb) m.scale.set(9, 9, 0.5);
        else if (l.missile) m.scale.set(4, 4, 0.7);
        else m.scale.set(1, 1, 1);
        m.lookAt(parent.localToWorld(look.set(l.x + l.vx, l.y + l.vy, l.z + l.vz)));
      });
      const activeDecoys = hunt.countermeasures?.active ?? [];
      for (let i = 0; i < decoys.length; i++) {
        const d = activeDecoys[i];
        const m = decoys[i];
        m.visible = Boolean(d);
        if (!d) continue;
        m.position.set(d.x, d.y, d.z);
        const fade = Math.max(0.25, Math.min(1, d.life / 2.2));
        const pulse = 7.5 * fade * (0.88 + 0.12 * Math.sin(d.life * 28));
        m.scale.set(pulse, pulse, 0.45 * fade);
        m.lookAt(parent.localToWorld(look.set(d.x + (d.vx || 0), d.y + (d.vy || 0), d.z + (d.vz || 1))));
      }
      return events;
    },

    // a shot of yours from `from` to `to` this frame, worth `damage` hits
    // (a fusion cannon's is worth more): the hunter it hit, if
    // any: { id, kind, at, size, down, on } (down: it's destroyed; otherwise it
    // took the hit and comes on; on: its drawn model, for a mark on it)
    hit: (from, to, damage = 1) => answer(hunt.hit(from, to, damage), damage),
    // the same for a hit told to you (another pilot's shot at one of yours)
    damage: (id, n = 1) => answer(hunt.damage(id, n), n),
    // the crews' ship powers (shipPowers.js): the RV's magnet, Han's
    // corkscrew, a portal's mouth (each says how many it had)
    pull: (at, r, speed, secs, daze) => hunt.pull(at, r, speed, secs, daze),
    breakOff: () => hunt.breakOff(),
    swallow: (at, r) => hunt.swallow(at, r),
    deployCountermeasure: (pos, vel) => hunt.deployCountermeasure(pos, vel),
    get countermeasures() {
      return hunt.countermeasures;
    },

    // everyone gone at once (you were shot down, or changed ship)
    clear() {
      for (const h of [...shown]) give(h);
      for (const [h, lv] of [...leaving]) {
        releaseView(lv.kind, lv.view);
        leaving.delete(h);
      }
      flashes.sweep();
      hunt.clear();
      for (const m of beams) m.visible = false;
      for (const m of decoys) m.visible = false;
      smoke.clear();
      wreck.clear();
    },

    // the broken pieces still hot, for the light pool beside the blasts' (wreckage.js's glows: it adds to `into`)
    wreckGlows: (into) => wreck.glows(into),

    // the bolts and countermeasure flares in flight, for the light they throw: { at, colour } (lib/three/fx/hitFx.js)
    *bolts() {
      for (const l of hunt.lasers) if (l.on) yield { at: l, colour: l.ion ? ION_LIGHT : l.missile ? MISSILE_LIGHT : factions[l.faction]?.laser ?? null };
      for (const d of hunt.countermeasures?.active ?? []) yield { at: d, colour: DECOY_LIGHT };
    },
    get count() {
      return hunt.count;
    },
    get targets() {
      return hunt.targets;
    },
    get incoming() {
      return hunt.incoming; // (the missiles after you: lib/combat/flight/incoming.js)
    },
    get active() {
      return hunt.active;
    },
    get bodies() {
      const out = [];
      for (const h of hunt.live) {
        if (!h.alive || h.pack.gone || h.hidden > 0 || hasTrait(h.type, 'rammer')) continue;
        out.push({ key: `h:${h.id}`, id: h.id, kind: h.kind, at: h.pos, prev: h.prev, vel: h.vel, size: h.type.size, side: 'foe', hit: (punch) => answer(hunt.damage(h.id, punch), punch), push: (dv) => knock(h, dv), shape: () => hunt.shape(h) });
      }
      return out;
    },
    // the law's eyes and numbers (wanted.js), and one faction sent off
    sees: (factions, range) => hunt.sees(factions, range),
    strength: (faction) => hunt.strength(faction),
    leave: (faction) => hunt.leave(faction),
    // for checking from a browser (live: the hunters themselves, each with its `cast`)
    get live() {
      return hunt.live;
    },
    get packs() {
      return hunt.packs;
    },
    wire: () => hunt.wire(),

    dispose() {
      this.clear();
      for (const list of Object.values(pool)) for (const m of list) drop(m);
      laserGeo.dispose();
      for (const m of [...Object.values(laserMats), ionMat, missileMat, decoyMat].flat()) m.dispose();
      for (const m of beams) m.removeFromParent();
      for (const m of decoys) m.removeFromParent();
      flashes.dispose();
      wreck.dispose();
      smoke.dispose();
    },
  };
}
