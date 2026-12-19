// Leviathans: now and then (director.js) something enormous passes.
//
// - Purrgil, for the Star Wars crews: a pod of three to five space whales,
//   each a long body with a pale belly, four tentacles trailing and a pair
//   of flukes, swimming past at their own pace on a convoy's lane (lanes.js)
//   with a slow wave down their bodies and their tentacles swaying (or,
//   where that lane would cut through a planet, across the space ahead).
// - A Cromulon, for Rick's: a giant stone head drifts in from one side,
//   stops facing you, and says what it always says (its jaw works while the
//   crew's lines run), then drifts off.
// - The bear, for Walt's: the pink teddy bear, one eye gone, half its face
//   burnt, tumbling slowly past on the purrgil's lane.
// Nothing hurts them: a bolt into one is a hit the scene can mention
// (`hit`). The purrgil take it as purrgil do (events/temper.js's jumper):
// shot at, they jump into hyperspace one after another, each lunging ahead
// in a flash, and the pass is over. One pass at a time (`busy`).
// From mid up a purrgil is Meshy's (scripts/meshy-creatures.mjs, painted and
// skinned: creatureLook.js), one mesh where the built one is eleven, asked
// for as the map is made (meshyProps.js), and swimming: its tail beating, its
// tentacles swaying (creatureLook.js's swim). A pod waits for it: no purrgil
// is drawn as the built one first and turned into the model as you watch
// (only the low tier, or a file that failed, has the built one). Each comes
// in as purrgil travel, out of hyperspace: stretched long and flashing its
// own blue, slowing onto its way and easing to its size (ARRIVE).
//
// createLeviathans(parent, { small, tier, loader }) → { pass(ship, who, rand, solids) → 'purrgil' | 'cromulon' | 'bear' | null,
//   update(dt, t, camera) → busy, hit(from, to) → boolean, busy, pod() → { n, mood, model } | null, dispose() }
//   (`tier` lib/device's unless given; `loader` a test's stand-in for the models' loader)
// Everything is in `parent`'s space (the map's). A pod's or the bear's lane
// keeps clear of `solids`: the map's, unless it's handed the frame's. Handed
// the `camera`, a pod parts round it (and the ship just ahead of it) rather
// than letting it through (temper.js's GIVE).
//
// PURRGIL: what a purrgil is made of, 1 unit long along −z (its nose at
// −0.5), the pod's and a migration's (events/playHerds.js) alike: each part
// { part, geo(seg) → BufferGeometry, mat: 'back' | 'belly' | 'eye', at, rot,
// scale, phase } (seg(big, low): a phone's fewer segments); PURRGIL_COLOURS
// its three colours
// purrgilBody({ small }) → { back, belly, colours: { back, belly } }: a
// purrgil merged to two geometries (kit.js's parts), its back (the body, head,
// tail and flukes) and its belly (the belly and the four tentacles), the
// eyes left off (a fiftieth of its length: a pixel or two from a herd's
// nearest, and not worth a third draw call)

import * as THREE from 'three';
import { device } from '../../lib/device';
import { creatureMaterial, paint, skin, swim, swimAt } from './creatureLook';
import { bend, createMood, gone, sense } from './events/temper';
import { parts } from './kit';
import { PROPS, fitted, loadProp } from './meshyProps';
import { bezier, convoyLane, flybyLane, laneLength, laneNear, tangent } from './lanes';
import { SOLIDS, forward } from './ship';
import { fadeIn, fadeOut, hyperOut } from './arrive';
import { createJumpFlashes } from './arriveFx';

const POD_MAX = 5;
const PURRGIL_SPEED = 2.2; // map units a second
const PURRGIL_LENGTH = 6; // the lead's, map units
const BEAR_SIZE = 7; // map units tall
const BEAR_SPEED = 1.6; // map units a second
const CROMULON = { far: 40, near: 24, ahead: 45, stop: 20, come: 6, talkFrom: 2.5, talkTo: 7, leave: 9, ramp: 2.5, drift: 3, gone: 90, fadeIn: 1.5, fadeOut: 15 };
const FLASH = 0.8; // (how much a jumping purrgil's glow rises for each of its flash's)
// a purrgil's arrival out of hyperspace: how long (s), how long it's drawn at first (times its
// length), how far behind its place it comes from (in its lengths), and how bright its flash
export const ARRIVE = Object.freeze({ time: 1.4, stretch: 4, from: 3, flash: 2.5 });
const BEAR_IN = 1.5; // (the bear grows in over this, s)
// (how far into its arrival a purrgil is, 0 … 1, `age` seconds after it first showed)
export const arrived = (age) => {
  const k = Math.min(1, Math.max(0, age / ARRIVE.time));
  return 1 - (1 - k) ** 3;
};

const { PI, sin, cos } = Math;

// ── a purrgil, 1 unit long along −z, its nose at −0.5 ──
const bodyGeo = (seg) => new THREE.CapsuleGeometry(0.12, 0.52, seg(6, 3), seg(16, 10)).rotateX(PI / 2);
const bellyGeo = (seg) => new THREE.CapsuleGeometry(0.085, 0.4, seg(5, 3), seg(12, 8)).rotateX(PI / 2);
const headGeo = (seg) => new THREE.SphereGeometry(0.15, seg(16, 10), seg(12, 8));
const tailGeo = (seg) => new THREE.ConeGeometry(0.09, 0.3, seg(10, 6)).rotateX(-PI / 2);
const flukeGeo = () => new THREE.BoxGeometry(0.34, 0.025, 0.14);
const tentacleGeo = (seg) => new THREE.CylinderGeometry(0.008, 0.03, 0.55, seg(6, 4)).translate(0, -0.275, 0).rotateX(-PI / 2);
const eyeGeo = () => new THREE.SphereGeometry(0.022, 8, 6);
export const PURRGIL = Object.freeze(
  [
    { part: 'body', geo: bodyGeo, mat: 'back' },
    { part: 'belly', geo: bellyGeo, mat: 'belly', at: [0, -0.06, 0.02] },
    { part: 'head', geo: headGeo, mat: 'back', at: [0, 0.01, -0.36], scale: [1, 0.9, 1.1] },
    { part: 'tail', geo: tailGeo, mat: 'back', at: [0, 0, 0.5], rot: [PI, 0, 0] },
    { part: 'flukes', geo: flukeGeo, mat: 'back', at: [0, 0, 0.62] },
    ...[0, 1, 2, 3].map((i) => {
      const a = (i / 4) * PI * 2 + PI / 4;
      return { part: 'tentacle', geo: tentacleGeo, mat: 'belly', at: [cos(a) * 0.09, sin(a) * 0.07 - 0.02, 0.3], phase: i * 1.7 };
    }),
    ...[-1, 1].map((s) => ({ part: 'eye', geo: eyeGeo, mat: 'eye', at: [s * 0.11, 0.03, -0.42] })),
  ].map(Object.freeze),
);
export const PURRGIL_COLOURS = Object.freeze({ back: '#4a3f8a', belly: '#b9b4d8', eye: '#7fd8ff' });

export function purrgilBody({ small = false } = {}) {
  const seg = (big, low) => (small ? low : big);
  const merged = (mat) => parts(PURRGIL.filter((p) => p.mat === mat).map((p) => [p.geo(seg), p.at, p.rot, p.scale]));
  return { back: merged('back'), belly: merged('belly'), colours: { back: PURRGIL_COLOURS.back, belly: PURRGIL_COLOURS.belly } };
}

// how close a segment from a to b passes the point c, at the nearest
const segmentDistance = (a, b, c) => {
  const ab = b.clone().sub(a);
  const l2 = ab.lengthSq();
  const t = l2 > 1e-9 ? Math.min(1, Math.max(0, c.clone().sub(a).dot(ab) / l2)) : 0;
  return a.clone().addScaledVector(ab, t).distanceTo(c);
};

// whether something going along `dir` (a unit vector) is `margin` past the
// ship yet, at `at`: past it, it's going away (holds lets the director go on)
export const pastShip = (at, dir, ship, margin = 0) => (at[0] - ship.x) * dir[0] + (at[1] - ship.y) * dir[1] + (at[2] - ship.z) * dir[2] > margin;
const PAST = 10; // map units past you a pod's lead (or the bear) is gone by

export function createLeviathans(parent, { small = false, tier = device().tier, loader, prepare = null } = {}) {
  const made = [];
  let disposed = false;
  const keep = (x) => (made.push(x), x);
  const outPose = { k: 1, width: 1, length: 1, ahead: 0, flash: 0, gone: false };
  const seg = (big, low) => (small ? low : big);
  const back = keep(new THREE.MeshStandardMaterial({ color: PURRGIL_COLOURS.back, roughness: 0.85, metalness: 0.05 }));
  const belly = keep(new THREE.MeshStandardMaterial({ color: PURRGIL_COLOURS.belly, roughness: 0.9 }));
  const eye = keep(new THREE.MeshBasicMaterial({ color: PURRGIL_COLOURS.eye, toneMapped: false }));
  const stone = keep(new THREE.MeshStandardMaterial({ color: '#8a8277', roughness: 0.95 }));
  const dark = keep(new THREE.MeshStandardMaterial({ color: '#4e4841', roughness: 1 }));
  const pale = keep(new THREE.MeshStandardMaterial({ color: '#d8d2c4', roughness: 0.8 }));
  const pink = keep(new THREE.MeshStandardMaterial({ color: '#e88aa6', roughness: 0.95 }));
  const burnt = keep(new THREE.MeshStandardMaterial({ color: '#2a2224', roughness: 1 }));
  const button = keep(new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.4, metalness: 0.3 }));

  // ── a purrgil (PURRGIL's parts, each geometry made once and shared by the pod) ──
  const mats = { back, belly, eye };
  const geos = new Map();
  const geoOf = (p) => {
    if (!geos.has(p.geo)) geos.set(p.geo, keep(p.geo(seg)));
    return geos.get(p.geo);
  };
  const purrgil = () => {
    const g = new THREE.Group();
    const tentacles = [];
    let flukes = null;
    for (const p of PURRGIL) {
      const m = new THREE.Mesh(geoOf(p), mats[p.mat]);
      if (p.at) m.position.set(...p.at);
      if (p.rot) m.rotation.set(...p.rot);
      if (p.scale) m.scale.set(...p.scale);
      if (p.part === 'tentacle') {
        m.userData.phase = p.phase;
        tentacles.push(m);
      }
      if (p.part === 'flukes') flukes = m;
      g.add(m);
    }
    g.visible = false;
    return { group: g, built: [...g.children], model: null, tentacles, flukes, back: 0, side: 0, rise: 0, scale: 1, phase: 0, age: -1, outAge: -1 };
  };
  const pod = { group: new THREE.Group(), members: Array.from({ length: POD_MAX }, purrgil), on: false, n: 0, pts: null, len: 1, t: 0, mood: null, shot: false, model: false };
  for (const m of pod.members) pod.group.add(m.group);
  parent.add(pod.group);
  // (Meshy's purrgil, from mid up, asked for now: one geometry for the pod, skinned and swimming, a
  // material each, so each can flash as it jumps. `ready` once it's in (and prepared) or has failed: till then a
  // pod's members are kept from view)
  let ready = tier === 'low';
  if (!ready)
    loadProp('purrgil', { loader }).then((p) => {
      if (!p || disposed) {
        ready = true;
        return;
      }
      const fit = new THREE.BoxGeometry(0.3, 0.3, 1); // (the built one's length, 1 along z)
      const g = keep(swim(skin(paint(fitted(p.geometry, fit, PROPS.purrgil), 'purrgil'), 'purrgil'), 'purrgil'));
      fit.dispose();
      for (const m of pod.members) {
        m.model = new THREE.Mesh(g, keep(creatureMaterial('purrgil')));
        m.model.updateMorphTargets();
        m.glow = m.model.material.emissiveIntensity;
        m.group.add(m.model);
        for (const c of m.built) c.visible = false;
      }
      if (prepare) {
        Promise.resolve(prepare(pod.group))
          .catch(() => {})
          .then(() => {
            if (disposed) return;
            pod.model = true;
            ready = true;
          });
      } else {
        pod.model = true;
        ready = true;
      }
    });

  // ── the Cromulon, a head 1 tall ──
  const headBox = keep(new THREE.BoxGeometry(0.8, 1, 0.66));
  const faceBox = keep(new THREE.BoxGeometry(0.7, 0.72, 0.1));
  const browBox = keep(new THREE.BoxGeometry(0.74, 0.1, 0.2));
  const socketBox = keep(new THREE.BoxGeometry(0.2, 0.16, 0.1));
  const eyeBall = keep(new THREE.SphereGeometry(0.06, seg(12, 8), seg(8, 6)));
  const jawBox = keep(new THREE.BoxGeometry(0.7, 0.26, 0.54).translate(0, -0.13, 0.2));
  const cromulon = (() => {
    const g = new THREE.Group();
    const skull = new THREE.Mesh(headBox, stone);
    const face = new THREE.Mesh(faceBox, dark);
    face.position.set(0, 0.08, -0.33);
    const brow = new THREE.Mesh(browBox, stone);
    brow.position.set(0, 0.3, -0.38);
    const sockets = [-1, 1].map((s) => {
      const so = new THREE.Mesh(socketBox, dark);
      so.position.set(s * 0.2, 0.17, -0.37);
      const ball = new THREE.Mesh(eyeBall, pale);
      ball.position.set(s * 0.2, 0.17, -0.4);
      return [so, ball];
    });
    const jaw = new THREE.Mesh(jawBox, stone);
    jaw.position.set(0, -0.28, -0.4);
    g.add(skull, face, brow, ...sockets.flat(), jaw);
    g.visible = false;
    return { group: g, jaw, on: false, age: 0, from: new THREE.Vector3(), stop: new THREE.Vector3(), away: new THREE.Vector3() };
  })();
  parent.add(cromulon.group);

  // ── the bear, 1 tall, its face on −z ──
  const bearBody = keep(new THREE.SphereGeometry(0.26, seg(16, 10), seg(12, 8)));
  const bearHead = keep(new THREE.SphereGeometry(0.2, seg(16, 10), seg(12, 8)));
  const bearEar = keep(new THREE.SphereGeometry(0.07, seg(10, 6), seg(8, 5)));
  const bearLimb = keep(new THREE.CapsuleGeometry(0.07, 0.18, seg(4, 2), seg(10, 6)));
  const bearMuzzle = keep(new THREE.SphereGeometry(0.09, seg(12, 8), seg(8, 6)));
  const bearEye = keep(new THREE.SphereGeometry(0.03, 8, 6));
  const bearBurn = keep(new THREE.SphereGeometry(0.205, seg(16, 10), seg(12, 8), 0, PI, 0, PI));
  const bear = (() => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bearBody, pink);
    body.scale.set(1, 1.15, 0.9);
    const head = new THREE.Mesh(bearHead, pink);
    head.position.set(0, 0.42, -0.02);
    // the burnt half: a shell over the right side of the head and the body
    const burn = new THREE.Mesh(bearBurn, burnt);
    burn.position.copy(head.position);
    burn.rotation.y = -PI / 2;
    const burnBody = new THREE.Mesh(bearBurn, burnt);
    burnBody.scale.set(1.28, 1.47, 1.15);
    burnBody.rotation.y = -PI / 2;
    const ears = [-1, 1].map((sx) => {
      const e = new THREE.Mesh(bearEar, sx < 0 ? pink : burnt);
      e.position.set(sx * 0.16, 0.58, -0.02);
      return e;
    });
    const muzzle = new THREE.Mesh(bearMuzzle, pink);
    muzzle.position.set(0, 0.36, -0.18);
    muzzle.scale.set(1.2, 0.8, 1);
    const nose = new THREE.Mesh(bearEye, button);
    nose.position.set(0, 0.38, -0.27);
    // one eye left, on its good side
    const eyeLeft = new THREE.Mesh(bearEye, button);
    eyeLeft.position.set(-0.08, 0.46, -0.18);
    const limbs = [];
    for (const [x, y, z, rx, rz] of [[-0.24, 0.12, -0.08, 0.3, 0.9], [0.24, 0.12, -0.08, 0.3, -0.9], [-0.14, -0.3, -0.06, -0.6, 0.35], [0.14, -0.3, -0.06, -0.6, -0.35]]) {
      const l = new THREE.Mesh(bearLimb, x > 0 ? burnt : pink);
      l.position.set(x, y, z);
      l.rotation.set(rx, 0, rz);
      limbs.push(l);
    }
    g.add(body, burnBody, head, burn, ...ears, muzzle, nose, eyeLeft, ...limbs);
    g.visible = false;
    return { group: g, on: false, pts: null, len: 1, t: 0, age: 0, spin: new THREE.Vector3(0.1, 0.2, 0.05) };
  })();
  parent.add(bear.group);
  const flashes = createJumpFlashes(parent, { most: POD_MAX });

  const p = [0, 0, 0];
  const d = [0, 0, 0];
  const pos = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  // (the camera's place in `parent`'s space: the pod gives way round it, and
  // so round the ship just ahead of it, temper.js's bend)
  const camAt = new THREE.Vector3();
  const camArr = [0, 0, 0];
  const look = new THREE.Vector3();
  const a3 = new THREE.Vector3();
  const bent = { at: [0, 0, 0], size: 1, glow: 1, look: null, sync: 0 };
  const member = { at: [0, 0, 0], size: 1, i: 0, ahead: [0, 0, -1] };

  return {
    // something passes: the side's leviathan (sides.js: the pod, the head
    // or the bear); null while one's already going, or when there's no
    // room for its lane
    pass(ship, who, rand = Math.random, solids = SOLIDS) {
      if (pod.on || cromulon.on || bear.on) return null;
      const kind = who?.leviathan ?? null;
      if (kind === 'bear') {
        const pts = convoyLane(ship, rand, solids) ?? laneNear(ship, rand, solids) ?? flybyLane(ship, rand, { cross: true }, solids);
        if (!pts) return null;
        bear.pts = pts;
        bear.len = laneLength(pts);
        bear.t = 0;
        bear.lead = null;
        bear.spin.set(0.08 + rand() * 0.1, 0.15 + rand() * 0.1, 0.04);
        bear.group.scale.setScalar(0.001);
        bear.age = 0;
        bear.group.rotation.set(rand() * PI, rand() * PI, 0);
        bear.on = true;
        return 'bear';
      }
      if (kind === 'purrgil') {
        // past you at a convoy's distance; beside a big planet, where that
        // lane would cut through it, across the space ahead instead
        const pts = convoyLane(ship, rand, solids) ?? laneNear(ship, rand, solids) ?? flybyLane(ship, rand, { cross: true }, solids);
        if (!pts) return null;
        pod.pts = pts;
        pod.len = laneLength(pts);
        pod.t = 0;
        pod.lead = null;
        pod.n = 3 + Math.floor(rand() * 3);
        pod.mood = createMood('jumper', { id: null });
        pod.shot = false;
        let behind = 0;
        pod.members.forEach((m, i) => {
          m.group.visible = false; // (update shows each, placed, as its turn on the lane comes)
          m.scale = i === 0 ? PURRGIL_LENGTH : PURRGIL_LENGTH * (0.75 + rand() * 0.25);
          m.group.scale.setScalar(m.scale);
          m.back = behind;
          behind += m.scale * (1.3 + rand() * 0.6);
          m.side = i === 0 ? 0 : (rand() - 0.5) * 10;
          m.rise = i === 0 ? 0 : (rand() - 0.5) * 5;
          m.phase = rand() * PI * 2;
          m.age = -1;
          m.outAge = -1;
        });
        pod.on = true;
        return 'purrgil';
      }
      const [fx, fz] = forward(ship.heading);
      const side = rand() < 0.5 ? -1 : 1;
      const rx = -fz * side;
      const rz = fx * side;
      cromulon.from.set(ship.x + fx * CROMULON.ahead + rx * CROMULON.far, ship.y + 2, ship.z + fz * CROMULON.ahead + rz * CROMULON.far);
      cromulon.stop.set(ship.x + fx * CROMULON.stop + rx * CROMULON.near, ship.y + 1.5, ship.z + fz * CROMULON.stop + rz * CROMULON.near);
      cromulon.away.set(rx + fx * 0.3, 0.05, rz + fz * 0.3).normalize();
      look.set(ship.x, ship.y, ship.z);
      cromulon.age = 0;
      cromulon.on = true;
      cromulon.group.scale.setScalar(0.001);
      cromulon.group.position.copy(cromulon.from);
      cromulon.group.lookAt(look);
      cromulon.group.rotateY(PI); // (its face is on its −z side)
      cromulon.jaw.rotation.x = 0;
      cromulon.group.visible = false;
      return 'cromulon';
    },

    get busy() {
      return pod.on || cromulon.on || bear.on;
    },
    // what holds the director off (scene.js): a pass until its lead's gone
    // by you (a pod's lane is long, and the rest of it is only a sight going
    // away), the Cromulon while it's here
    holds(ship) {
      if (cromulon.on) return true;
      const going = (o) => o.on && !(ship && o.lead && pastShip(o.lead.at, o.lead.dir, ship, PAST));
      return going(pod) || going(bear);
    },

    update(dt, t, camera) {
      let busy = false;
      if (pod.on) {
        busy = true;
        const seen = camera ? parent.worldToLocal(camera.getWorldPosition(camAt)).toArray(camArr) : null;
        // (shot at since the last frame: they jump, one after another)
        sense(pod.mood, { dt, shot: pod.shot });
        pod.shot = false;
        if (ready) pod.t += (dt * PURRGIL_SPEED) / pod.len;
        let anyLeft = false;
        for (let i = 0; i < pod.n; i++) {
          const m = pod.members[i];
          const ti = pod.t - m.back / pod.len;
          // (not yet on its way, or its model not in yet: kept from view, so none is first seen
          // as the built one; the pod's way waits with it)
          if (ti < 0 || !ready) {
            m.group.visible = false;
            anyLeft = true;
            continue;
          }
          if (ti > 1) {
            // (past the lane's end: jump out into hyperspace instead of vanishing)
            m.outAge = m.outAge < 0 ? 0 : m.outAge + dt;
            hyperOut(m.outAge, outPose);
            if (outPose.gone) {
              m.group.visible = false;
              continue;
            }
            anyLeft = true;
            bezier(pod.pts, 1, p);
            tangent(pod.pts, 1, d);
            dir.set(d[0], d[1], d[2]).normalize();
            right.crossVectors(dir, up).normalize();
            pos.set(p[0], p[1], p[2]).addScaledVector(right, m.side).addScaledVector(up, m.rise);
            pos.addScaledVector(dir, PURRGIL_SPEED * m.outAge + outPose.ahead * m.scale);
            const w = t * 0.9 + m.phase;
            pos.addScaledVector(up, sin(w) * 0.6);
            m.group.scale.set(m.scale * outPose.width, m.scale * outPose.width, m.scale * outPose.length);
            if (m.model) {
              m.model.material.emissiveIntensity = m.glow + outPose.flash * FLASH;
              swimAt('purrgil', t, m.phase, m.model.morphTargetInfluences);
            }
            m.group.position.copy(pos);
            m.group.lookAt(a3.copy(pos).addScaledVector(dir, -1));
            m.group.visible = true;
            if (outPose.flash > 0.01) flashes.show(m, pos, m.scale * 2.2, outPose.flash);
            continue;
          }
          anyLeft = true;
          m.group.visible = true;
          m.age = m.age < 0 ? 0 : m.age + dt;
          const k = arrived(m.age);
          bezier(pod.pts, ti, p);
          tangent(pod.pts, ti, d);
          dir.set(d[0], d[1], d[2]).normalize();
          right.crossVectors(dir, up).normalize();
          pos.set(p[0], p[1], p[2]).addScaledVector(right, m.side).addScaledVector(up, m.rise);
          // the slow wave down the body: a nod and a sway that run along the pod
          const w = t * 0.9 + m.phase;
          pos.addScaledVector(up, sin(w) * 0.6);
          if (i === 0) pod.lead = { at: pos.toArray(), dir: dir.toArray() };
          // (a jump: a lunge ahead, shrinking into a flash, then gone)
          member.at = pos.toArray(member.at);
          member.size = m.scale;
          member.i = i;
          member.ahead = dir.toArray(member.ahead);
          bend(pod.mood, member, seen, bent);
          if (!(bent.size > 0)) {
            m.group.visible = false;
            continue;
          }
          // (out of hyperspace: from behind its place, drawn long and thin, slowing onto it)
          const late = 1 - k;
          pos.set(bent.at[0], bent.at[1], bent.at[2]).addScaledVector(dir, -late * late * ARRIVE.from * m.scale);
          const sz = m.scale * bent.size;
          m.group.scale.set(sz * (0.3 + 0.7 * k), sz * (0.3 + 0.7 * k), sz * (1 + (ARRIVE.stretch - 1) * late));
          if (m.model) {
            m.model.material.emissiveIntensity = m.glow + (bent.glow - 1) * FLASH + late * ARRIVE.flash;
            swimAt('purrgil', t, m.phase, m.model.morphTargetInfluences);
          }
          m.group.position.copy(pos);
          m.group.lookAt(a3.copy(pos).addScaledVector(dir, -1)); // (lookAt points +z at the target: the nose is −z)
          m.group.rotateX(sin(w) * 0.08);
          m.group.rotateZ(sin(w * 0.7) * 0.06);
          m.flukes.rotation.x = sin(w * 1.3) * 0.2;
          for (const tn of m.tentacles) {
            tn.rotation.x = 0.12 + 0.18 * sin(t * 1.3 + tn.userData.phase + m.phase);
            tn.rotation.y = 0.14 * sin(t * 0.9 + tn.userData.phase * 1.3);
          }
        }
        if (!anyLeft || gone(pod.mood, pod.n)) {
          pod.on = false;
          for (const m of pod.members) m.group.visible = false;
        }
      }
      flashes.sweep();
      if (bear.on) {
        busy = true;
        bear.age += dt;
        bear.t += (dt * BEAR_SPEED) / bear.len;
        if (bear.t > 1) {
          bear.on = false;
          bear.group.visible = false;
        } else {
          const inK = Math.min(1, bear.age / BEAR_IN) ** 0.5;
          const outK = fadeOut(bear.t - 0.94, 0.06);
          bear.group.scale.setScalar(BEAR_SIZE * Math.max(0.001, inK * outK));
          bear.group.visible = true;
          bezier(bear.pts, bear.t, p);
          tangent(bear.pts, bear.t, d);
          bear.group.position.set(p[0], p[1] + sin(t * 0.4) * 0.8, p[2]);
          bear.lead = { at: [p[0], p[1], p[2]], dir: dir.set(d[0], d[1], d[2]).normalize().toArray() };
          bear.group.rotation.x += dt * bear.spin.x;
          bear.group.rotation.y += dt * bear.spin.y;
          bear.group.rotation.z += dt * bear.spin.z;
        }
      }
      if (cromulon.on) {
        busy = true;
        cromulon.age += dt;
        const age = cromulon.age;
        const g = cromulon.group;
        if (age < CROMULON.come) {
          const k = age / CROMULON.come;
          const e = 1 - (1 - k) ** 3;
          g.position.lerpVectors(cromulon.from, cromulon.stop, e);
        } else if (age > CROMULON.leave) {
          const ramp = fadeIn(age - CROMULON.leave, CROMULON.ramp);
          g.position.addScaledVector(cromulon.away, dt * CROMULON.drift * ramp);
          g.rotateY(dt * 0.05 * ramp);
        }
        const distOut = g.position.distanceTo(cromulon.stop);
        const fade = fadeIn(age, CROMULON.fadeIn) * fadeOut(distOut - (CROMULON.gone - CROMULON.fadeOut), CROMULON.fadeOut);
        g.scale.setScalar(9 * Math.max(0.001, fade));
        g.visible = true;
        // the talking: the jaw opens and shuts four times
        let open = 0;
        if (age > CROMULON.talkFrom && age < CROMULON.talkTo) {
          const k = (age - CROMULON.talkFrom) / (CROMULON.talkTo - CROMULON.talkFrom);
          open = Math.max(0, sin(k * PI * 4)) * 0.45;
        }
        cromulon.jaw.rotation.x = -open;
        if (age > CROMULON.leave && distOut > CROMULON.gone) {
          cromulon.on = false;
          g.visible = false;
        }
      }
      return busy;
    },

    // a bolt from `from` to `to` (Vector3s, map space) into one of them
    hit(from, to) {
      if (pod.on) {
        for (let i = 0; i < pod.n; i++) {
          const m = pod.members[i];
          if (!m.group.visible) continue;
          if (segmentDistance(from, to, m.group.position) < m.scale * 0.16) {
            pod.shot = true; // (they'll jump)
            return true;
          }
        }
      }
      if (cromulon.on && segmentDistance(from, to, cromulon.group.position) < 4.5) return true;
      if (bear.on && segmentDistance(from, to, bear.group.position) < BEAR_SIZE * 0.5) return true;
      return false;
    },

    // the pod passing, or null: how many, its mood (temper.js's), whether Meshy's purrgil is in,
    // and how far each shown has come out of hyperspace (0 … 1)
    pod: () => (pod.on ? { n: pod.n, mood: pod.mood, model: pod.model, arrived: pod.members.slice(0, pod.n).map((m) => (m.age < 0 ? 0 : arrived(m.age))) } : null),

    dispose() {
      disposed = true;
      pod.group.removeFromParent();
      cromulon.group.removeFromParent();
      bear.group.removeFromParent();
      flashes.dispose();
      for (const x of made) x.dispose();
    },
  };
}
