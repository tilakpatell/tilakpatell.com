// Rogue worlds, near: each a body of its own (near.js's build, the planets'),
// in the look its seed gives it (lib/space/planetLook.js), so a world adrift
// between the stars has its ground, its clouds and its air as a planet round
// a star has, and not the one brown ball every rogue was. One the flight
// lands wears the map baked from its ground, through the build's `dress`
// (the context it hands is the landing's own for a rogue: { id, row, rogue,
// type }). It is lit by the star that lights the most of it, dimly: it has
// none of its own.
//
// The nearest `most` are bodies; any past them, and any body still being
// readied, is a plain ball in its look's colour (one instanced draw, none
// when there are none), so a rogue is never missing where its disc gave way.
// A middle-layer wonder's rogue has no lattice row: it takes its type from
// its seed, wears its look, and is handed to no landing.
//
// It is nearThings.js's drawer for the kind 'rogue':
// createRogues(group, { make, prepare, tier, most, starFor, step }) → { update(rows, camera, t, surfaceTime), built() → ids, dispose() }
//   make(look, opts) → a body (near.js's make); rows: nearThings.js's entries, nearest first;
//   starFor(at) → { at, colour, strength } | null: what lights a point; step() → the pace's
//   quality step, 0 to 3
// ROGUE_LIGHT: how much of that star's light a rogue takes, at the least and at the most
// rogueOf(entry) → { thing: { id, seed, size }, type, of } | null: what a near entry's look and
//   context are made from (of: null for a wonder's)

import * as THREE from 'three';
import { traitsOf } from '../gen/catalogue';
import { planetLook, rogueLookRow, rogueTypeOf } from '../../../lib/space/planetLook';

export const ROGUE_LIGHT = Object.freeze({ least: 0.45, most: 0.9 });
const BALL = new THREE.SphereGeometry(0.5, 24, 16); // (shared, never disposed)
const HOME = new THREE.Vector3(0, 0, 0);
const STAND_INS = 16; // (rogues near at once are a handful: the lattice has one in thirty of its things)

export function rogueOf(e) {
  if (e?.row?.kind === 'rogue' && e.row.seed != null) {
    const type = traitsOf(e.row).type ?? 'rock';
    return { thing: e.row, type, of: { id: e.row.id, row: e.row, rogue: true, type } };
  }
  // (a wonder's: pickNear lends it as it is)
  if (e?.wonder?.seed != null) return { thing: { id: e.wonder.id, seed: e.wonder.seed, size: e.size }, type: rogueTypeOf(e.wonder.seed), of: null };
  return null;
}

export function createRogues(group, { make, prepare = null, tier = 'mid', most = 2, starFor = () => null, step = () => 0 } = {}) {
  const bodies = new Map(); // id → { body, look, ready }
  const seen = new Set();
  let balls = null; // (the stand-ins, made when the first is wanted)
  let ballsReady = false;
  let last = null;
  const sunDir = new THREE.Vector3();
  const sunColour = new THREE.Color();
  const sun = [{ dir: sunDir, color: sunColour }];
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const colour = new THREE.Color();

  const ballsFor = () => {
    if (!balls) {
      balls = new THREE.InstancedMesh(BALL, new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }), STAND_INS);
      balls.name = 'things:rogue';
      balls.frustumCulled = false;
      balls.count = 0;
      balls.visible = false;
      group.add(balls);
      // (shown once its shader is made: no frame waits for it)
      const done = () => (ballsReady = true);
      const w = prepare?.(balls);
      if (w?.then) w.then(done, done);
      else done();
    }
    return balls;
  };

  const build = (id, r, e) => {
    const look = planetLook(rogueLookRow(r.thing, r.type));
    const body = make(look, { r: e.size, tier, ...(r.of ? { of: r.of } : {}) });
    body.group.name = `rogue:${id}`;
    body.group.visible = false;
    group.add(body.group);
    const rec = { body, look, ready: false };
    const done = () => {
      rec.ready = true;
      body.group.visible = true;
    };
    const w = prepare?.(body.group);
    if (w?.then) w.then(done, done);
    else done();
    bodies.set(id, rec);
    return rec;
  };

  return {
    update(rows, camera, t, surfaceTime = t) {
      const now = typeof performance !== 'undefined' ? performance.now() / 1000 : t;
      const dt = last === null ? 0 : Math.max(0, Math.min(0.1, now - last));
      last = now;
      seen.clear();
      let spare = 0;
      const detail = 1 - Math.max(0, Math.min(3, step() | 0)) * 0.25;
      for (let i = 0; i < rows.length; i++) {
        const e = rows[i];
        const r = rogueOf(e);
        let rec = r && i < most ? (bodies.get(e.id) ?? build(e.id, r, e)) : null;
        if (rec) {
          seen.add(e.id);
          const { body } = rec;
          body.group.position.set(e.at[0], e.at[1], e.at[2]);
          // lit by what lights the most of it, never brightly: it is a long way from any star
          const star = starFor(e.at);
          if (star) sunDir.set(star.at[0] - e.at[0], star.at[1] - e.at[1], star.at[2] - e.at[2]);
          else sunDir.copy(HOME).sub(body.group.position);
          if (sunDir.lengthSq() < 1e-9) sunDir.set(0, 1, 0);
          // (the body's shader works in the world's axes and the map turns with the ship: the way to its
          // star is turned with it, or its day side swings round as the ship steers)
          sunDir.normalize().transformDirection(body.group.parent.matrixWorld);
          const k = star ? Math.min(ROGUE_LIGHT.most, Math.max(ROGUE_LIGHT.least, star.strength ?? ROGUE_LIGHT.least)) : ROGUE_LIGHT.least;
          sunColour.set(star?.colour ?? '#ffffff').multiplyScalar(k * 1.25);
          body.setSuns(sun);
          body.setDetail?.(detail);
          body.update(surfaceTime, camera, dt);
        }
        if (rec?.ready) continue;
        // (a stand-in: past the nearest, not yet readied, or nothing to make a look from)
        const b = ballsFor();
        if (spare >= STAND_INS) continue;
        rec ??= bodies.get(e.id) ?? null;
        colour.set(rec?.look.swatch ?? (r ? planetLook(rogueLookRow(r.thing, r.type)).swatch : e.look?.color ?? '#4a3f38'));
        s.setScalar(e.size * 2);
        b.setMatrixAt(spare, m4.compose(p.set(e.at[0], e.at[1], e.at[2]), q, s));
        b.setColorAt(spare, colour);
        spare++;
      }
      for (const [id, rec] of bodies) {
        if (seen.has(id)) continue;
        rec.body.group.removeFromParent();
        rec.body.dispose();
        bodies.delete(id);
      }
      if (balls) {
        balls.count = spare;
        balls.visible = spare > 0 && ballsReady;
        if (spare) {
          balls.instanceMatrix.needsUpdate = true;
          if (balls.instanceColor) balls.instanceColor.needsUpdate = true;
        }
      }
    },
    built: () => [...bodies.keys()],
    dispose() {
      for (const rec of bodies.values()) {
        rec.body.group.removeFromParent();
        rec.body.dispose();
      }
      bodies.clear();
      if (balls) {
        balls.removeFromParent();
        balls.material.dispose();
        balls.dispose();
        balls = null;
        ballsReady = false;
      }
    },
  };
}
