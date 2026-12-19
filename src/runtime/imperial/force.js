// The Force in the tour's rooms: real bodies to move, and what is seen and
// felt when they move. The rules are lib/force/powers.js's (what each power
// costs, rests, reaches and how hard it moves what it reaches); this places
// a room's loose things as bodies (lib/physics, Rapier), draws each as its
// model (Poly Haven's CC0 barrel, crate and tool chest, public/hq/models/,
// credited in public/hq/CREDITS.md), and when a power is used applies its
// impulses and raises its effects:
//
// - the air: a ring of refraction that runs out from where the power
//   lands (./picture.js's shock), no ring drawn, only the room bent;
// - the floor: dust lifted where a thing is struck and, for the slam, in a
//   ring round you (lib/three/dust.js);
// - the light: a short cold pulse from the hand (a point light, which
//   lights the walls and whatever is near), and for sense a light on each
//   one found, not an outline.
//
// The one who uses it is the eye here (the tour's camera is the walker's eye,
// whichever view draws him: ./walker.js): `caster` is the eye's place and the
// way it faces. A room with no
// loose things still takes every power; push and pull then move nothing.
//
//   PROPS: the kinds, their files, masses and colliders' shapes
//   placeable(room, list) → the props that stand on the room's floor  (pure)
//   holdImpulse(at, vel, target, mass, dt) → [x, y, z]   the grip's spring  (pure)
//   physicsWithRetry(make, tries) → the physics world, or null after `tries` failed loads
//   createForce({ scene, room, renderer, picture }) → Promise<{
//     cast(name, caster, now) → { ok, why, touched }, release(caster, now),
//     can(name, now) → whether the meter and the power's rest allow it now,
//     pay(name, now, caster?) → { ok, why }   a power's cost spent from the one meter and its rest
//       begun, moving nothing (a word to the crew the Force backs: ./crewInteract.js's `spends`),
//       the hand's cold light raised where a caster is given,
//     step(dt, now, caster), state(now) → { meter, max, rests, gripping },
//     bodies, dispose() }>

import * as T from 'three';
import { createPhysics } from '../../lib/physics/world';
import { loadGltf } from '../../lib/three/gltf';
import { createDust } from '../../lib/three/dust';
import { METER, POWERS, bladeHits, createMeter, gripAt, holdOn, impulseOf, ready, refill, spend, targetsOf } from '../../lib/force/powers';

const BASE = import.meta.env.BASE_URL + 'hq/models/';
export const PROPS = Object.freeze({
  crate: Object.freeze({ file: 'crate.glb', mass: 25, shape: 'cuboid' }),
  barrel: Object.freeze({ file: 'barrel.glb', mass: 60, shape: 'cylinder' }),
  toolchest: Object.freeze({ file: 'toolchest.glb', mass: 90, shape: 'cuboid' }),
});

// A prop stands where the room's walker could stand, inside its bounds.
export function placeable({ bounds: [left, right, front, rear], walkable }, list = []) {
  return list.filter(({ x, z, kind }) => PROPS[kind] && x > left && x < right && z > front && z < rear && (!walkable || walkable(x, z)));
}

// The grip holds a body at its target as a damped spring: the impulse that
// takes it most of the way there over the frame and kills most of its speed.
export function holdImpulse(at, vel, target, mass, dt, { stiffness = 40, damping = 9 } = {}) {
  return [0, 1, 2].map((i) => mass * ((target[i] - at[i]) * stiffness - vel[i] * damping) * dt + (i === 1 ? mass * 9.81 * dt : 0));
}

const facingOf = (camera) => [-Math.sin(camera.rotation.y), -Math.cos(camera.rotation.y)];

// The engine, asked again when a load fails: its load gives up after a
// while (lib/physics/engine.js's timeoutMs) and is not kept, and on a page
// whose frames take seconds the first one can run out, which left a room
// whose powers moved nothing for the whole visit.
export async function physicsWithRetry(make = () => createPhysics({ gravity: -9.81 }), tries = 3) {
  for (let i = 0; i < tries; i++) {
    const physics = await make().catch((err) => {
      if (import.meta.env.DEV) console.warn(`The Force's physics did not load (try ${i + 1} of ${tries})`, err);
      return null;
    });
    if (physics) return physics;
  }
  return null;
}

export async function createForce({ scene, room, renderer, picture = null }) {
  const physics = await physicsWithRetry();
  const [left, right, front, rear] = room.bounds;
  if (physics) {
    // the deck and its four walls, so nothing falls or flies out of the room
    const w = right - left;
    const d = rear - front;
    const cx = (left + right) / 2;
    const cz = (front + rear) / 2;
    physics.add({ type: 'fixed', position: [cx, -0.5, cz], group: 'floor', colliders: [{ shape: 'cuboid', args: [w / 2 + 2, 0.5, d / 2 + 2] }] });
    for (const [x, z, hx, hz] of [[left - 0.5, cz, 0.5, d / 2 + 1], [right + 0.5, cz, 0.5, d / 2 + 1], [cx, front - 0.5, w / 2 + 1, 0.5], [cx, rear + 0.5, w / 2 + 1, 0.5]])
      physics.add({ type: 'fixed', position: [x, 6, z], colliders: [{ shape: 'cuboid', args: [hx, 6, hz] }] });
  }
  const root = new T.Group();
  root.name = 'force-props';
  root.userData.noLightmap = true;
  scene.add(root);
  const list = placeable(room, room.props);
  const models = {};
  await Promise.all(
    [...new Set(list.map((p) => p.kind))].map(async (kind) => {
      models[kind] = await loadGltf(BASE + PROPS[kind].file, { renderer }).catch(() => null);
    }),
  );
  const bodies = [];
  for (const p of list) {
    const model = models[p.kind];
    if (!model) continue;
    const mesh = model.scene.clone(true);
    mesh.traverse((o) => {
      if (o.isMesh) o.castShadow = o.receiveShadow = true;
    });
    const box = new T.Box3().setFromObject(mesh);
    const size = box.getSize(new T.Vector3());
    const centre = box.getCenter(new T.Vector3());
    // the model about its middle, so the body's place is the model's middle
    const pivot = new T.Group();
    mesh.position.sub(centre);
    pivot.add(mesh);
    pivot.position.set(p.x, size.y / 2, p.z);
    pivot.rotation.y = p.yaw ?? 0;
    root.add(pivot);
    const kind = PROPS[p.kind];
    const collider = kind.shape === 'cylinder' ? { shape: 'cylinder', args: [size.y / 2, Math.max(size.x, size.z) / 2] } : { shape: 'cuboid', args: [size.x / 2, size.y / 2, size.z / 2] };
    const body = physics?.add({ type: 'dynamic', position: [p.x, size.y / 2, p.z], rotation: new T.Quaternion().setFromEuler(pivot.rotation).toArray(), mass: kind.mass, friction: 0.6, restitution: 0.1, sleeping: true, colliders: [collider] });
    bodies.push({ id: `${p.kind}-${bodies.length}`, kind: p.kind, mass: kind.mass, pivot, body, last: new T.Vector3().copy(pivot.position), vel: new T.Vector3(), at: pivot.position.toArray() });
  }
  // the one walking, as a body that shoves what it walks into (the eye's
  // place, a capsule from the deck to the shoulders)
  const walker = physics?.add({ type: 'kinematicPositionBased', position: [0, 0.9, 0], colliders: [{ shape: 'capsule', args: [0.55, 0.32] }] });
  physics?.step(1 / 60);

  // fine deck grit, kicked low and thin: a few small cards a strike, never a cloud
  const dust = createDust({ count: 160, colour: 0x6f747b, size: 0.22, life: 0.9 });
  dust.mesh.userData.noLightmap = true;
  scene.add(dust.mesh);
  const pulse = new T.PointLight(0xcfe3ff, 0, 9, 2);
  scene.add(pulse);
  const finds = [];
  let pulseLeft = 0;
  let senseFrom = -Infinity;
  let sensed = [];
  let grip = null;
  let state = { meter: createMeter(), rests: {} };
  const tmp = new T.Vector3();
  const q = new T.Quaternion();

  function burst(at, n) {
    dust.burst([at[0], 0.05, at[2]], n);
  }
  function flash(caster, strength) {
    pulse.position.set(caster.at[0] + caster.facing[0] * 0.6, caster.at[1] - 0.25, caster.at[2] + caster.facing[1] * 0.6);
    pulse.intensity = strength;
    pulseLeft = 0.35;
  }
  const bodyAt = (b) => ({ id: b.id, at: b.pivot.position.toArray(), mass: b.mass });

  function cast(name, caster, now) {
    if (name === 'grip' && grip) return release(caster, now);
    const tried = spend(state, name, now, { blade: false });
    if (!tried.ok) return { ok: false, why: tried.why, touched: [] };
    state = tried.state;
    const near = bodies.map(bodyAt);
    const touched = targetsOf(name, caster, near);
    const p = POWERS[name];
    const ahead = [caster.at[0] + caster.facing[0] * Math.min(p.range, 4), caster.at[1] - 0.4, caster.at[2] + caster.facing[1] * Math.min(p.range, 4)];
    if (name === 'push' || name === 'pull' || name === 'slam') {
      for (const t of touched) {
        const b = bodies.find((x) => x.id === t.id);
        b.body?.push(impulseOf(name, caster, t));
        burst(t.at, name === 'slam' ? 5 : 3);
      }
      if (name === 'slam') for (let i = 0; i < 12; i++) burst([caster.at[0] + Math.cos(i * 0.52) * 3.5, 0, caster.at[2] + Math.sin(i * 0.52) * 3.5], 1);
      picture?.shock(name === 'slam' ? caster.at : ahead, name === 'slam' ? 1 : name === 'push' ? 0.7 : 0.45);
      flash(caster, name === 'slam' ? 60 : 30);
    } else if (name === 'grip') {
      const t = touched[0];
      if (t) grip = { body: bodies.find((x) => x.id === t.id), from: now, base: t.at[1] };
      picture?.shock(t ? t.at : ahead, 0.3);
      flash(caster, 18);
    } else if (name === 'sense') {
      sensed = targetsOf('sense', caster, room.people ?? []);
      senseFrom = now;
      flash(caster, 12);
    }
    return { ok: true, touched: touched.map((t) => t.id) };
  }

  // the grip let go: thrown along the facing, or dropped where it is held
  function release(caster, now, thrown = true) {
    if (!grip) return { ok: false, why: 'none', touched: [] };
    const b = grip.body;
    if (thrown && b.body) {
      const v = POWERS.grip.fling;
      b.body.push([caster.facing[0] * v * b.mass, 2 * b.mass, caster.facing[1] * v * b.mass]);
      picture?.shock(b.pivot.position.toArray(), 0.5);
    }
    grip = null;
    return { ok: true, touched: [b.id] };
  }

  function step(dt, now, caster) {
    if (grip) {
      const held = holdOn(state, dt, now);
      state = held.state;
      const t = now - grip.from;
      if (!held.held || t > POWERS.grip.hold) release(caster, now, false);
      else if (grip.body.body) {
        const b = grip.body;
        // held out in front, raised by the grip's rise
        const target = [caster.at[0] + caster.facing[0] * 2.6, grip.base + gripAt(t), caster.at[2] + caster.facing[1] * 2.6];
        b.body.push(holdImpulse(b.pivot.position.toArray(), b.vel.toArray(), target, b.mass, dt));
      }
    }
    if (physics) {
      walker?.body.setNextKinematicTranslation({ x: caster.at[0], y: 0.9, z: caster.at[2] });
      physics.step(dt);
      for (const b of bodies) {
        if (!b.body) continue;
        const [x, y, z] = b.body.position();
        b.pivot.position.set(x, y, z);
        b.pivot.quaternion.copy(q.fromArray(b.body.quaternion()));
        b.vel.copy(tmp.copy(b.pivot.position).sub(b.last).divideScalar(Math.max(dt, 1e-3)));
        b.last.copy(b.pivot.position);
      }
    }
    dust.update(dt);
    picture?.tickShock(dt);
    if (pulseLeft > 0) {
      pulseLeft = Math.max(0, pulseLeft - dt);
      pulse.intensity *= Math.pow(0.002, dt);
      if (!pulseLeft) pulse.intensity = 0;
    }
    // sense's light on each one found, as it rises and fades
    while (finds.length < sensed.length) {
      const l = new T.PointLight(0xffd2a8, 0, 4, 2);
      scene.add(l);
      finds.push(l);
    }
    const lit = now - senseFrom < POWERS.sense.duration ? Math.min(1, (now - senseFrom) / 0.33, (POWERS.sense.duration - (now - senseFrom)) / 1) : 0;
    finds.forEach((l, i) => {
      const s = sensed[i];
      l.intensity = s ? 6 * lit : 0;
      if (s) l.position.set(s.at[0], s.at[1] + 1.2, s.at[2]);
    });
  }

  // the meter paid for a power that moves nothing here: the crew's Force warning, its probe
  function pay(name, now, caster = null) {
    const tried = spend(state, name, now, { blade: false });
    if (!tried.ok) return { ok: false, why: tried.why };
    state = tried.state;
    if (caster) flash(caster, 14);
    return { ok: true, why: null };
  }

  return {
    bodies,
    cast,
    release,
    can: (name, now) => ready(state, name, now, { blade: false }) === true,
    pay,
    step,
    hits: (a, b) => bladeHits(a, b, bodies.map(bodyAt)),
    state(now) {
      return { meter: refill(state.meter, now).value, max: METER.max, rests: state.rests, gripping: Boolean(grip) };
    },
    facingOf,
    dispose() {
      scene.remove(root, dust.mesh, pulse, ...finds);
      dust.dispose();
      pulse.dispose();
      finds.forEach((l) => l.dispose());
      physics?.dispose();
    },
  };
}

export { facingOf };
