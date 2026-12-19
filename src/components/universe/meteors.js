// A meteor stream (director.js): a couple of dozen rocks cross your path
// ahead of you, at your height, on a straight run from far out on one side
// to far out on the other (lanes.js's meteorLane). Each is a target the
// guns can lock on to and a bolt can pop; one that reaches the ship hits
// it (the scene takes it off the shields). The rocks are a baked hero rock (heroRocks.js's STORM_ROCK, the
// generated fragment, at the quality level's rung) once it is in, a stone till then (stone.js's, shaded round),
// one instanced draw, tumbling as they go.
//
// stormPlan(lane, rand, n) → [{ at, vel, size }] is pure (tested): where
// each rock starts and how it goes. METEOR_SIZE: the least and most a rock's size.
// createMeteors(parent, { small, tier, detail }) → { storm(ship, rand, solids, { lane, look, damage, n }) → boolean,
//   add(rocks, { damage }) → their ids (rocks [{ at, vel, size }] put where they're told: a rift's own, or
//   what's left of something torn apart at its lip; as many as there's room for),
//   well(at, axis, r, open, dt) → [{ id, at, size }] (an open rift's pull on every rock, riftRules.js's
//   riftFall, each drawn out along its fall as it speeds; the ones it swallowed this frame, gone),
//   take(id) → { at, size } | null (one gone from the stream: the scene's to break),
//   update(dt, ship) → events, hit(from, to) → { at, size } | null, targets,
//   count, clear(), dispose() }
// Events: { type: 'meteor', damage }. Points are in `parent`'s space.
// `solids` are what its lane keeps clear of: the map's, unless it's handed
// the frame's (a generated planet or station among them). Handed a `lane`,
// it runs that (the caller's: a comet's ice, a black hole's debris,
// events/playSweeps.js), `n` of them (as many as it holds, at most); `look`
// 'ice' is pale ice (a draw of its own beside the rock's, nothing drawn at
// rest), each shard a hit of `damage`, else METEOR's.

import * as THREE from 'three';
import { meteorLane } from './lanes';
import { SOLIDS } from './ship';
import { rockHook, stone } from '../../lib/three/rock';
import { faceGridOf } from '../../lib/three/faceGrid';
import { fitted, upgrade } from './meshyProps';
import { heroMaterial, loadHero } from './heroRocks';
import { RIFT_WELL, riftFall, riftStretch } from './riftRules';
import { ROCK_SCALE } from './scale';
import { fadeIn, fadeOut } from './arrive';

// (each rock grown against the ship as the home belt's are, scale.js's ROCK_SCALE: 0.25 to 0.7 till the owner's
// "make the meteor storm rocks … bigger too", 2026-12-09; the stream as many times wider and taller with them, so
// its rocks cover as much of its breadth as they did, proofs/Proofs/Grown.lean's storm_kept, and a storm is still
// 24 of them; its run along the lane, its pace and each hit kept)
const METEOR = { count: 24, speed: [12, 16], size: [0.25 * ROCK_SCALE, 0.7 * ROCK_SCALE], spread: 40, across: 4 * ROCK_SCALE, up: 3 * ROCK_SCALE, damage: 8, life: 30 };
const METEOR_FADE = 0.8; // seconds each rock eases in and out
const ICE = { count: 36, small: 24, color: '#d6ecf7', roughness: 0.35, metalness: 0.05 }; // (a comet's shower: more and smaller to the eye, pale)
export const METEOR_SIZE = METEOR.size;
const SHIP_R = 0.3; // how close a rock must come to the ship's way to hit it, past its drawn face (meetsRock)
const BOLT_R = 0.12; // and a bolt to a rock, past its drawn face

// n rocks along the lane's first `spread` units from its start, scattered a
// little across and up, none on top of another, each moving the lane's way
export function stormPlan([from, to], rand, n = METEOR.count) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const dir = [dx / len, dy / len, dz / len];
  const across = [-dir[2], 0, dir[0]];
  const rocks = [];
  for (let i = 0; i < n; i++) {
    const size = METEOR.size[0] + rand() * (METEOR.size[1] - METEOR.size[0]);
    let at = null;
    for (let tries = 0; tries < 30 && !at; tries++) {
      const along = rand() * METEOR.spread;
      const side = (rand() * 2 - 1) * METEOR.across;
      const up = (rand() * 2 - 1) * METEOR.up;
      const p = [from[0] + dir[0] * along + across[0] * side, from[1] + dir[1] * along + up, from[2] + dir[2] * along + across[2] * side];
      if (rocks.every((r) => Math.hypot(r.at[0] - p[0], r.at[1] - p[1], r.at[2] - p[2]) > r.size + size + 0.2)) at = p;
    }
    if (!at) continue;
    const speed = METEOR.speed[0] + rand() * (METEOR.speed[1] - METEOR.speed[0]);
    rocks.push({ at, vel: [dir[0] * speed, dir[1] * speed, dir[2] * speed], size });
  }
  return rocks;
}

// the point of a segment from a to b nearest the point c (into `out`)
const nearestOn = (a, b, c, out) => {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const l2 = abx * abx + aby * aby + abz * abz;
  const t = l2 > 1e-9 ? Math.min(1, Math.max(0, ((c.x - a.x) * abx + (c.y - a.y) * aby + (c.z - a.z) * abz) / l2)) : 0;
  return out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
};

// A rock's turn and its scale at `clock`, as it's drawn: tumbling, or drawn out along a rift's fall and thinned
const tmpV = new THREE.Vector3();
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const spinQ = new THREE.Quaternion();
const spinE = new THREE.Euler();
export function meteorTurn(r, clock, q, sc) {
  if (r.stretch > 0.01) {
    const l = Math.sqrt(1 + r.stretch);
    q.setFromUnitVectors(Z_AXIS, tmpV.copy(r.vel).normalize()).multiply(spinQ.setFromAxisAngle(Z_AXIS, r.spin[2] * clock * 3));
    return sc.set(r.size / l, r.size / l, r.size * (1 + r.stretch));
  }
  q.setFromEuler(spinE.set(r.spin[0] * clock, r.spin[1] * clock, r.spin[2] * clock));
  return sc.setScalar(r.size);
}

// Whether the segment from a to b comes within `reach` of rock r as it's drawn (`geometry`, the shape its draw
// has now: the stone, or Meshy's from the mid tier up): past its furthest corner it can't; inside, the segment's
// point nearest its middle, in the rock's own frame, against its face along the way from the middle to that point
// (lib/three/faceGrid.js: the outermost face, so a pocket along that way counts as rock)
const hq = new THREE.Quaternion();
const hs = new THREE.Vector3();
const hp = new THREE.Vector3();
export function meetsRock(r, a, b, reach, geometry, clock) {
  const grid = faceGridOf(geometry);
  meteorTurn(r, clock, hq, hs);
  const most = Math.max(hs.x, hs.y, hs.z);
  nearestOn(a, b, r.at, hp);
  if (hp.distanceTo(r.at) >= reach + most * grid.outer) return false;
  hp.sub(r.at).applyQuaternion(hq.invert()).divide(hs);
  const l = hp.length();
  if (l < 1e-9) return true;
  return l < grid.face(hp.x, hp.y, hp.z) + reach / Math.min(hs.x, hs.y, hs.z);
}

// (Lutetia's measured shape, from Rosetta's camera, for a stream of broken rock; S-type, the belt's stony tone)
export const STORM_ROCK = Object.freeze({ id: 'lutetia', color: '#898277' });

export function createMeteors(parent, { small = false, tier = 'high', detail = tier } = {}) {
  const MAX = small ? 16 : METEOR.count;
  const ICE_MAX = small ? ICE.small : ICE.count;
  // (a stone shaded round, its grain on its corners, pitted on high and mid, the pits held on it as it
  // flies: lib/three/rock. The belt's eighty-faced rock read as a lump of facets this close)
  const geo = stone(4242, { detail: small ? 2 : 3, smooth: true });
  const mat = rockHook(new THREE.MeshStandardMaterial({ color: '#8a7f72', roughness: 0.92, metalness: 0.04, vertexColors: true }), { tier, still: true });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.name = 'meteors';
  parent.add(mesh);
  // (ice: the same shapes, pale and glossier, no pitting: its own draw while there's any)
  const iceMat = new THREE.MeshStandardMaterial({ color: ICE.color, roughness: ICE.roughness, metalness: ICE.metalness, vertexColors: true });
  const ice = new THREE.InstancedMesh(geo, iceMat, ICE_MAX);
  ice.count = 0;
  ice.visible = false; // (an instanced mesh of none is still a draw: shown only while it has shards)
  ice.frustumCulled = false;
  ice.name = 'meteors ice';
  parent.add(ice);
  // (from mid up, Meshy's asteroid and ice in their places, when they come: meshyProps.js)
  // (each shape's face grid made as it comes, not on the first hit: 3.7 ms for the stone, 18 for Meshy's, once)
  faceGridOf(geo);
  const warm = (m) => () => !m.userData.propGone && faceGridOf(m.geometry);
  // (the rock: the baked hero rock on every level, its rung by the level, fitted to the stone's size so a hit is
  // where it was; the stone's geometry stays, the ice's till Meshy's ice comes)
  loadHero(STORM_ROCK.id, { detail, far: false }).then((hero) => {
    if (!hero || mesh.userData.propGone) return;
    mesh.geometry = fitted(hero.geometry, geo);
    hero.geometry.dispose();
    mesh.material = heroMaterial(hero, { color: STORM_ROCK.color, still: true });
    mesh.userData.prop = STORM_ROCK.id;
    faceGridOf(mesh.geometry);
  }, () => {});
  upgrade(ice, 'ice', { tier }).then(warm(ice), () => {});
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const along = new THREE.Vector3();
  const fell = [0, 0, 0];
  const here = [0, 0, 0];
  const live = []; // { id, at: Vector3, vel: Vector3, size, spin: [x, y, z], age, hp, hpMax, kind, faction, threat }
  let made = 0;
  let clock = 0;
  const targets = [];
  const was = new THREE.Vector3(); // the ship a frame ago (a rock is tested against its whole way since: no tunnelling)
  const now = new THREE.Vector3();
  let seen = false;

  const draw = () => {
    let rocks = 0;
    let shards = 0;
    for (const r of live) {
      // (falling into a rift: drawn out along its fall and thinned, still turning about it; else tumbling)
      meteorTurn(r, clock, q, sc);
      const k = fadeIn(r.age, METEOR_FADE) * fadeOut(r.age - (METEOR.life - METEOR_FADE), METEOR_FADE);
      sc.multiplyScalar(Math.max(1e-3, k));
      if (r.ice) ice.setMatrixAt(shards++, m.compose(r.at, q, sc));
      else mesh.setMatrixAt(rocks++, m.compose(r.at, q, sc));
    }
    mesh.count = rocks;
    ice.count = shards;
    ice.visible = shards > 0;
    mesh.instanceMatrix.needsUpdate = true;
    ice.instanceMatrix.needsUpdate = true;
  };
  const drop = (r) => {
    const i = live.indexOf(r);
    if (i >= 0) live.splice(i, 1);
  };

  return {
    // a stream across the ship's path, if there's room for one; or along the lane it's handed
    storm(ship, rand = Math.random, solids = SOLIDS, { lane: given = null, look = 'rock', damage = METEOR.damage, n = null } = {}) {
      const lane = given ?? meteorLane(ship, rand, solids);
      if (!lane) return false;
      const isIce = look === 'ice';
      const room = isIce ? ICE_MAX : MAX;
      let held = live.filter((r) => r.ice === isIce).length;
      for (const r of stormPlan(lane, rand, Math.min(n ?? room, room))) {
        if (held >= room) break;
        held += 1;
        made += 1;
        live.push({ id: `meteor-${made}`, side: 'neutral', at: new THREE.Vector3(...r.at), vel: new THREE.Vector3(...r.vel), size: r.size, spin: [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1], age: 0, hp: 1, hpMax: 1, kind: 'meteor', faction: 'rocks', threat: 0, ice: isIce, damage });
      }
      draw();
      return live.length > 0;
    },

    add(rocks, { damage = METEOR.damage } = {}) {
      const ids = [];
      for (const r of rocks) {
        if (live.filter((x) => !x.ice).length >= MAX) break;
        made += 1;
        const id = `meteor-${made}`;
        const spin = [Math.sin(made * 12.9898) * 2, Math.sin(made * 78.233) * 2, Math.sin(made * 37.719) * 2];
        live.push({ id, at: new THREE.Vector3(...r.at), vel: new THREE.Vector3(...r.vel), size: r.size, spin, age: 0, hp: 1, hpMax: 1, kind: 'meteor', faction: 'rocks', threat: 0, ice: false, damage });
        ids.push(id);
      }
      draw();
      return ids;
    },

    well(at, axis, r, open, dt) {
      const gone = [];
      for (const rock of [...live]) {
        rock.at.toArray(here);
        const v = riftFall(rock.vel.toArray(fell), here, at, axis, r, open, dt, Math.max(1, rock.size / 0.8));
        rock.vel.set(v[0], v[1], v[2]);
        rock.stretch = v === fell ? 0 : riftStretch(rock.vel.length());
        if (rock.at.distanceTo(along.set(at[0], at[1], at[2])) < RIFT_WELL.gulp * r + rock.size * 0.5) {
          drop(rock);
          gone.push({ id: rock.id, at: rock.at.clone(), size: rock.size });
        }
      }
      if (gone.length) draw();
      return gone;
    },

    take(id) {
      const rock = live.find((x) => x.id === id);
      if (!rock) return null;
      drop(rock);
      draw();
      return { at: rock.at.clone(), size: rock.size };
    },

    update(dt, ship) {
      const events = [];
      if (ship) {
        now.set(ship.x, ship.y, ship.z);
        if (!seen) was.copy(now);
        seen = true;
      } else seen = false;
      if (!live.length) return events;
      clock += dt;
      for (const r of [...live]) {
        r.age += dt;
        r.at.addScaledVector(r.vel, dt);
        if (r.age > METEOR.life) {
          drop(r);
          continue;
        }
        if (ship && meetsRock(r, was, now, SHIP_R, (r.ice ? ice : mesh).geometry, clock)) {
          drop(r);
          events.push({ type: 'meteor', damage: r.damage, at: r.at.clone(), size: r.size });
        }
      }
      if (ship) was.copy(now);
      draw();
      return events;
    },

    // a bolt from `from` to `to` (Vector3s) into a rock: pops it
    hit(from, to) {
      for (const r of live) {
        if (meetsRock(r, from, to, BOLT_R, (r.ice ? ice : mesh).geometry, clock)) {
          drop(r);
          draw();
          return { at: r.at.clone(), size: r.size };
        }
      }
      return null;
    },

    // the rocks still coming, for the guns (targeting.js)
    get targets() {
      targets.length = 0;
      for (const r of live) targets.push(r);
      return targets;
    },
    get count() {
      return live.length;
    },

    clear() {
      live.length = 0;
      draw();
    },

    dispose() {
      mesh.removeFromParent();
      ice.removeFromParent();
      for (const m of [mesh, ice]) m.userData.propGone = true;
      for (const m of [mesh, ice])
        if (m.userData.prop) {
          m.geometry.dispose();
          m.material.dispose();
        }
      mesh.dispose();
      ice.dispose();
      geo.dispose();
      mat.dispose();
      iceMat.dispose();
    },
  };
}
