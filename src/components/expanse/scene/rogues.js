// Rogue worlds, near: each a body of its own (near.js's build, the planets'),
// in the look its seed gives it (lib/space/planetLook.js), so a world adrift
// between the stars has its ground, its clouds and its air as a planet round
// a star has, and not the one brown ball every rogue was. One the flight
// lands wears the map baked from its ground, through the build's `dress`
// (the context it hands is the landing's own for a rogue: { id, row, rogue,
// type }). It has no star, so it has no day side: it shows by the light of
// space alone (lib/space/starlight.js's spaceSuns: two faint lights from
// opposite ways, leaned to the colour of the space it is in), dark but never
// lost against the sky. Only one that has drifted in among a star's worlds
// takes that star's light, by the square of the distance and with no floor
// under it, so it fades to nothing well inside the star's reach. And it
// turns, as every world does (lib/space/spin.js), on the orbits' clock.
//
// The nearest `most` are bodies; any past them, and any body still being
// readied, is a plain ball in its look's colour (one instanced draw, none
// when there are none), so a rogue is never missing where its disc gave way.
// A middle-layer wonder's rogue has no lattice row: it takes its type from
// its seed, wears its look, and is handed to no landing.
//
// It is nearThings.js's drawer for the kind 'rogue':
// createRogues(group, { make, prepare, tier, most, starFor, step, space }) → { update(rows, camera, t, surfaceTime), built() → ids, dispose() }
//   make(look, opts) → a body (near.js's make); rows: nearThings.js's entries, nearest first;
//   starFor(at) → { at, colour, strength, full? } | null: the star that reaches a point
//   strongest; step() → the pace's quality step, 0 to 3; space(at) → { colour, k } | null:
//   the light of space there (the universe map's sky/place.js; none: the plain night sky's)
// ROGUE_LIGHT = { most, sun }: the most of a star's light a rogue takes, and the share under
//   which it has no sun at all
// rogueLight(e, star, space, out, lit = spaceSuns(space)) → out = { sun: 0…most (the star's
//   share, 0: none), key, back }: what lights a rogue at e.at, as numbers (key and back:
//   spaceSuns's, which a rogue works out once: it stays where it is)
// rogueOf(entry) → { thing: { id, seed, size }, type, of } | null: what a near entry's look and
//   context are made from (of: null for a wonder's)

import * as THREE from 'three';
import { traitsOf } from '../gen/catalogue';
import { planetLook, rogueLookRow, rogueTypeOf } from '../../../lib/space/planetLook';
import { spinAngle, spinOf, spinQuat } from '../../../lib/space/spin';
import { lightShare, spaceSuns } from '../../../lib/space/starlight';

export const ROGUE_LIGHT = Object.freeze({ most: 0.9, sun: 0.12 });
const UP = [0, 1, 0];

export function rogueLight(e, star, space, out = {}, lit = spaceSuns(space)) {
  out.key = lit.key;
  out.back = lit.back;
  out.sun = 0;
  if (star?.at) {
    const d = Math.hypot(star.at[0] - e.at[0], star.at[1] - e.at[1], star.at[2] - e.at[2]);
    // (a star with no full distance of its own: an eighth of its reach, where a generated system's worlds are)
    const k = lightShare(d, star.full ?? (star.reach ?? 0) / 8, { most: ROGUE_LIGHT.most, least: 0 }) * Math.min(1, (star.power ?? 1));
    if (k >= ROGUE_LIGHT.sun) out.sun = k;
  }
  return out;
}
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

export function createRogues(group, { make, prepare = null, tier = 'mid', most = 2, starFor = () => null, step = () => 0, space = () => null } = {}) {
  const bodies = new Map(); // id → { body, look, ready }
  const seen = new Set();
  let balls = null; // (the stand-ins, made when the first is wanted)
  let ballsReady = false;
  let last = null;
  const sunDir = new THREE.Vector3();
  const sunColour = new THREE.Color();
  const backDir = new THREE.Vector3();
  const backColour = new THREE.Color();
  const sun = [{ dir: sunDir, color: sunColour }, { dir: backDir, color: backColour }];
  const lit = {};
  const turn = [0, 0, 0, 1];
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
    // (the light of space where it is, worked out once: a rogue stays put, and a frame makes nothing)
    const rec = { body, look, ready: false, spin: spinOf(id, { kind: 'rogue' }), suns: spaceSuns(space(e.at)) };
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
      group.updateWorldMatrix(true, false);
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
          spinQuat(rec.spin, spinAngle(rec.spin, t), UP, turn);
          body.group.quaternion.set(turn[0], turn[1], turn[2], turn[3]);
          // no star: the light of space from two ways, the brighter from the galaxy's side and a
          // little above (neither is a sun: no day side); among a star's worlds, that star by the
          // square of how far off it is, and space's light from behind
          const star = starFor(e.at);
          rogueLight(e, star, null, lit, rec.suns);
          if (lit.sun > 0) sunDir.set(star.at[0] - e.at[0], star.at[1] - e.at[1], star.at[2] - e.at[2]);
          else sunDir.copy(HOME).sub(body.group.position).setY(sunDir.y + sunDir.length() * 0.5 + 1);
          if (sunDir.lengthSq() < 1e-9) sunDir.set(0, 1, 0);
          // (in the world's axes, where the body's shader reads it: the map this group is in turns with the ship)
          sunDir.normalize().transformDirection(group.matrixWorld);
          backDir.copy(sunDir).negate();
          if (lit.sun > 0) {
            sunColour.set(star.colour ?? '#ffffff').multiplyScalar(lit.sun * 1.25);
            backColour.setRGB(lit.key[0], lit.key[1], lit.key[2]);
          } else {
            sunColour.setRGB(lit.key[0], lit.key[1], lit.key[2]);
            backColour.setRGB(lit.back[0], lit.back[1], lit.back[2]);
          }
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
