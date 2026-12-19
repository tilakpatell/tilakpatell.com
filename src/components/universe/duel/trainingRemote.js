// The training remote: a hovering ball of a drill droid, the kind a
// swordsman learns to turn blaster bolts on. It circles you 3.5 to 5 m off,
// bobbing at head height, and at each shot its lens gathers a red glint for
// REMOTE.charge s (the tell) before it fires a slow training bolt at your
// chest. The bolt flies by the site's one bolt step (lib/combat/bolt.js), and
// a raised blade meets it: the duel's own rule for a bolt on a guard
// (sevenForms.js's deflectDetail, through roomDuel's deflectBolt) says how.
// Raised inside the parry window, the bolt goes back where it came from, at
// the remote's middle when the parry was perfect and a few degrees off when
// it was not; held up longer, the guard only turns it, 18 to 35 degrees wide,
// into the walls. A bolt returned into the remote stuns it: it reels, drops
// and sparks, and fires nothing for REMOTE.stun s. A bolt let through stings.
//
// The rules draw nothing and are tested alone; the drawing is a machined
// sphere of gunmetal (physically based, grained, its seams creased), its
// emitters, two antennae, the lens and its glint (a sprite and a light, no
// shader of its own), the bolts drawn by lib/three/combat/bolts.js as every
// world's are.
//
//   REMOTE: its numbers (m, s, rad, m/s)
//   createRemoteRules({ rng, wall }) → rules: { pos, phase ('rest' | 'charge' | 'stunned'), charge (0…1), aim,
//     step(dt, me: [x, z]) → events [{ type: 'charge' } | { type: 'fire', from, dir }], stun(), shots, returned, stings }
//   orbitAt(me, angle, radius, height, wall) → [x, y, z] the place on its circle round you, kept inside the room
//   returnDir(kind, perfect, at, home, rng) → [x, y, z] the way a bolt met on a blade goes on (deflectDetail's kind)
//   roomSolid(a, b, wall) → { at, normal } | null where a bolt's step meets the floor or the room's round wall
//   createTrainingRemote(scene, { level, seed, wall }) → remote: { root, rules, active, start(at), stop(),
//     step(dt, { me, body, blade, deflect }) → events, view(), dispose() }
//     me: [x, z] you on the floor; body: { a, b, r } your capsule; blade: { a, b } your blade while it guards, else null
//     deflect(at, dir) → deflectDetail's answer, with its sparks and sound; events: the bolt step's, and 'stun'

import * as T from 'three';
import { createBolts } from '../../../lib/combat/bolt';
import { createBoltMeshes } from '../../../lib/three/combat/bolts';
import { creased, grain } from '../../../lib/three/grain';
import { seeded } from '../../../lib/seeded';
import { follow } from './duelCamera';

export const REMOTE = Object.freeze({
  radius: Object.freeze([3.5, 5]),
  height: Object.freeze([1.45, 2.05]),
  orbit: 0.38, // rad/s round you
  bob: 0.09, // m up and down
  place: 0.42, // s: the half-life of its drift to its place on the circle
  rest: Object.freeze([1.4, 2.6]), // s between shots
  charge: 0.75, // s its glint gathers before it fires
  speed: 12, // m/s: a drill's bolt, slower than a soldier's
  range: 16, // m
  chest: 1.28, // m above the floor it aims at
  stun: 1.9, // s it reels after a bolt returned into it
  size: 0.13, // m: the sphere's radius
  hitR: 0.22, // m: the body a returned bolt must meet
  guard: 0.18, // m: how near a raised blade's line a bolt is turned
  wide: Object.freeze([0.31, 0.61]), // rad a held guard turns a bolt off its line (18 to 35°)
  off: Object.freeze([0.02, 0.05]), // rad a return outside the perfect moment misses true by
});

const span = (rng, [a, b]) => a + rng() * (b - a);

export function orbitAt(me, angle, radius, height, wall = 7.6) {
  let x = me[0] + Math.sin(angle) * radius;
  let z = me[1] + Math.cos(angle) * radius;
  const r = Math.hypot(x, z);
  if (r > wall) {
    x *= wall / r;
    z *= wall / r;
  }
  return [x, height, z];
}

export function createRemoteRules({ rng = Math.random, wall = 7.6 } = {}) {
  let angle = rng() * Math.PI * 2;
  let radius = span(rng, REMOTE.radius);
  let radiusWant = radius;
  let way = rng() < 0.5 ? 1 : -1;
  let t = 0;
  let wait = span(rng, REMOTE.rest);
  let placed = false;
  const v = [0, 0, 0];
  const rules = {
    pos: [0, REMOTE.height[0], 0],
    phase: 'rest',
    charge: 0,
    aim: [0, REMOTE.chest, 0],
    shots: 0,
    returned: 0,
    stings: 0,
    step(dt, me) {
      const events = [];
      t += dt;
      // round you, now and then turning back or drawing in or out
      if (rules.phase !== 'stunned') angle += way * REMOTE.orbit * dt;
      if (rng() < dt * 0.25) way = -way;
      if (rng() < dt * 0.35) radiusWant = span(rng, REMOTE.radius);
      radius += (radiusWant - radius) * Math.min(1, dt * 0.8);
      const bobH = (REMOTE.height[0] + REMOTE.height[1]) / 2 + Math.sin(t * 1.7) * REMOTE.bob;
      // stunned, it sags and drifts no further
      const want = orbitAt(me, angle, radius, rules.phase === 'stunned' ? REMOTE.height[0] - 0.35 : bobH, wall);
      if (!placed) {
        rules.pos = [...want];
        placed = true;
      }
      for (let i = 0; i < 3; i++) [rules.pos[i], v[i]] = follow(rules.pos[i], v[i], want[i], REMOTE.place, dt);
      rules.aim = [me[0], REMOTE.chest, me[1]];
      wait -= dt;
      if (rules.phase === 'stunned') {
        rules.charge = 0;
        if (wait <= 0) {
          rules.phase = 'rest';
          wait = span(rng, REMOTE.rest);
        }
      } else if (rules.phase === 'rest') {
        rules.charge = 0;
        if (wait <= 0) {
          rules.phase = 'charge';
          wait = REMOTE.charge;
          events.push({ type: 'charge' });
        }
      } else if (rules.phase === 'charge') {
        rules.charge = Math.min(1, 1 - wait / REMOTE.charge);
        if (wait <= 0) {
          // at your chest, a hand's breadth either way
          const to = [me[0] + (rng() - 0.5) * 0.24, REMOTE.chest + (rng() - 0.5) * 0.18, me[1] + (rng() - 0.5) * 0.24];
          const d = to.map((x, i) => x - rules.pos[i]);
          const l = Math.hypot(...d) || 1;
          events.push({ type: 'fire', from: [...rules.pos], dir: d.map((x) => x / l) });
          rules.shots++;
          rules.phase = 'rest';
          rules.charge = 0;
          wait = span(rng, REMOTE.rest);
        }
      }
      return events;
    },
    stun() {
      rules.phase = 'stunned';
      rules.charge = 0;
      rules.returned++;
      wait = REMOTE.stun;
    },
  };
  return rules;
}

// (dir turned by `by` radians about an axis square to it, the axis chosen by `spin`)
function turned(dir, by, spin) {
  const d = new T.Vector3(...dir).normalize();
  const side = new T.Vector3(0, 1, 0).cross(d);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize().applyAxisAngle(d, spin);
  return d.applyAxisAngle(side, by).toArray();
}

export function returnDir(kind, perfect, at, home, rng = Math.random) {
  const d = home.map((x, i) => x - at[i]);
  const l = Math.hypot(...d) || 1;
  const back = d.map((x) => x / l);
  if (kind === 'return') return perfect ? back : turned(back, span(rng, REMOTE.off), rng() * Math.PI * 2);
  // a guard only held: turned wide of the way back, never down into the floor at your feet
  const out = turned(back, span(rng, REMOTE.wide), rng() * Math.PI * 2);
  if (out[1] < -0.15) {
    const h = Math.hypot(out[0], out[2]) || 1;
    const k = Math.sqrt(1 - 0.15 * 0.15) / h;
    return [out[0] * k, -0.15, out[2] * k];
  }
  return out;
}

export function roomSolid(a, b, wall = 7.6) {
  let best = null;
  if (b[1] < 0 && a[1] >= 0) {
    const t = a[1] / (a[1] - b[1]);
    best = { t, at: [a[0] + (b[0] - a[0]) * t, 0, a[2] + (b[2] - a[2]) * t], normal: [0, 1, 0] };
  }
  // the round wall: |p(t)| = wall on the floor's plane, the first crossing outward
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const A = dx * dx + dz * dz;
  if (A > 1e-12 && Math.hypot(b[0], b[2]) > wall) {
    const B = 2 * (a[0] * dx + a[2] * dz);
    const C = a[0] * a[0] + a[2] * a[2] - wall * wall;
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const t = (-B + Math.sqrt(disc)) / (2 * A);
      if (t >= 0 && t <= 1 && (!best || t < best.t)) {
        const at = [a[0] + dx * t, a[1] + (b[1] - a[1]) * t, a[2] + dz * t];
        const n = Math.hypot(at[0], at[2]) || 1;
        best = { t, at, normal: [-at[0] / n, 0, -at[2] / n] };
      }
    }
  }
  return best ? { at: best.at, normal: best.normal } : null;
}

// a soft round glow, white at its heart (for the lens's glint: SpriteMaterial, no shader of its own)
function glowTexture(size = 64) {
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - half, y - half) / half;
      const a = Math.max(0, 1 - r);
      const k = a * a * (0.6 + 0.4 * Math.exp(-r * r * 30));
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = Math.round(255 * Math.min(1, 0.35 + 0.65 * Math.exp(-r * r * 40)));
      data[i + 2] = Math.round(255 * Math.min(1, 0.25 + 0.75 * Math.exp(-r * r * 60)));
      data[i + 3] = Math.round(255 * k);
    }
  }
  const tex = new T.DataTexture(data, size, size, T.RGBAFormat);
  tex.colorSpace = T.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function remoteBody(level) {
  const g = new T.Group();
  g.name = 'training-remote';
  const hi = level === 'high' || level === 'ultra';
  const shell = grain(new T.MeshStandardMaterial({ color: 0x34373c, metalness: 0.86, roughness: 0.34 }), 'metal', { repeat: 1.5 });
  const dark = grain(new T.MeshStandardMaterial({ color: 0x17181b, metalness: 0.7, roughness: 0.5 }), 'metal', { repeat: 3 });
  const brass = grain(new T.MeshStandardMaterial({ color: 0x8a6a3c, metalness: 0.92, roughness: 0.3 }), 'metal', { repeat: 2 });
  const lensMat = new T.MeshStandardMaterial({ color: 0x220405, metalness: 0.2, roughness: 0.12, emissive: new T.Color(1, 0.08, 0.04), emissiveIntensity: 0.4 });
  const owned = [shell, dark, brass, lensMat];
  const geos = [];
  const add = (geo, mat, setup) => {
    geos.push(geo);
    const m = new T.Mesh(geo, mat);
    m.castShadow = true;
    setup?.(m);
    g.add(m);
    return m;
  };
  add(new T.SphereGeometry(REMOTE.size, hi ? 48 : 32, hi ? 32 : 24), shell);
  // its seam, a band round its middle, and a ring round the lens
  add(creased(new T.TorusGeometry(REMOTE.size * 1.004, 0.009, 12, 64)), brass, (m) => (m.rotation.x = Math.PI / 2));
  add(creased(new T.TorusGeometry(0.034, 0.006, 12, 32)), dark, (m) => (m.position.z = REMOTE.size * 0.97));
  // the emitters: short barrels round it, each with a red lens at its mouth
  const barrel = creased(new T.CylinderGeometry(0.016, 0.021, 0.034, 20));
  const pip = new T.SphereGeometry(0.0085, 16, 12);
  geos.push(barrel, pip);
  const ways = [[0.55, 0.3], [-0.55, 0.3], [0.9, -0.35], [-0.9, -0.35], [2.2, 0.15], [-2.2, 0.15], [Math.PI, -0.5]];
  for (const [yaw, pitch] of ways) {
    const out = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const m = new T.Mesh(barrel, dark);
    m.position.copy(out).multiplyScalar(REMOTE.size + 0.008);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), out);
    m.castShadow = true;
    g.add(m);
    const lens = new T.Mesh(pip, lensMat);
    lens.position.copy(out).multiplyScalar(REMOTE.size + 0.026);
    g.add(lens);
  }
  // two whip antennae, and the lens it looks with
  const whip = new T.CylinderGeometry(0.0022, 0.0032, 0.15, 12);
  for (const side of [1, -1]) add(whip, dark, (m) => {
    m.position.set(side * 0.05, REMOTE.size + 0.06, -0.03);
    m.rotation.z = -side * 0.35;
  });
  const lens = add(new T.SphereGeometry(0.026, 24, 16), lensMat, (m) => (m.position.z = REMOTE.size * 0.95));
  return { group: g, lens, lensMat, owned, geos };
}

export function createTrainingRemote(scene, { level = 'high', seed = 11, wall = 7.6 } = {}) {
  const rng = seeded(seed);
  const root = new T.Group();
  root.name = 'training-remote-root';
  root.visible = false;
  scene.add(root);
  const body = remoteBody(level);
  root.add(body.group);
  const glowTex = glowTexture();
  const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff3020, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }));
  glow.position.z = REMOTE.size * 1.05;
  glow.scale.setScalar(0.001);
  body.group.add(glow);
  const light = new T.PointLight(0xff2a14, 0, 3.2, 2);
  light.position.z = REMOTE.size * 1.2;
  body.group.add(light);
  const bolts = createBolts({ pool: 10 });
  const drawn = createBoltMeshes(scene, { pool: 10, flashes: 8, look: null });
  let rules = createRemoteRules({ rng, wall });
  let active = false;
  let t = 0;
  const look = new T.Vector3();

  const remote = {
    root,
    get rules() {
      return rules;
    },
    get active() {
      return active;
    },
    start(me = [0, 0]) {
      rules = createRemoteRules({ rng, wall });
      rules.step(0, me);
      active = true;
      root.visible = true;
    },
    stop() {
      active = false;
      root.visible = false;
      bolts.clear();
      drawn.sync([]);
    },
    step(dt, { me = [0, 0], body: you = null, blade = null, deflect = () => ({ kind: 'hit', perfect: false }) } = {}) {
      const out = [];
      t += dt;
      if (active) {
        for (const e of rules.step(dt, me)) {
          out.push(e);
          if (e.type === 'fire') bolts.fire({ from: e.from, dir: e.dir, speed: REMOTE.speed, range: REMOTE.range, owner: 'remote', side: 'remote', deflect: true, colour: '#ff3b30' });
        }
      }
      const bodies = [{ id: 'remote', a: rules.pos, b: rules.pos, r: REMOTE.hitR, side: 'remote' }];
      if (you) bodies.push({ id: 'you', a: you.a, b: you.b, r: you.r, side: 'you' });
      const blades = blade ? [{ id: 'you', base: blade.a, tip: blade.b, r: REMOTE.guard, side: 'you' }] : [];
      for (const e of bolts.step(dt, { solids: (a, b) => roomSolid(a, b, wall + 0.4), bodies, blades })) {
        if (e.type === 'deflect') {
          // the duel's rule for a bolt on a guard says how it goes on (and plays its sparks and sound)
          const res = deflect(new T.Vector3(...e.at), new T.Vector3(...e.bolt.dir));
          e.bolt.dir = returnDir(res.kind === 'return' ? 'return' : 'deflect', Boolean(res.perfect), e.at, rules.pos, rng);
          e.bolt.speed = REMOTE.speed * (res.perfect ? 1.6 : 1.25);
          out.push({ ...e, kind: res.kind, perfect: Boolean(res.perfect) });
          continue;
        }
        if (e.type === 'hit' && e.body.id === 'remote') {
          rules.stun();
          out.push({ type: 'stun', at: e.at });
        } else if (e.type === 'hit' && e.body.id === 'you') rules.stings++;
        if (e.type === 'hit' || e.type === 'solid') drawn.flash(e.at);
        out.push(e);
      }
      drawn.sync(bolts.live());
      drawn.update(dt);
      // the drawing: where the rules have it, its lens on you, reeling when stunned, its glint by the charge
      body.group.position.set(...rules.pos);
      look.set(rules.aim[0], rules.aim[1], rules.aim[2]);
      body.group.lookAt(look);
      if (rules.phase === 'stunned') {
        body.group.rotateZ(Math.sin(t * 23) * 0.5);
        body.group.rotateX(Math.sin(t * 17) * 0.3);
      }
      const k = rules.charge;
      const lit = rules.phase === 'stunned' ? 0.05 : 0.4 + 5.5 * k * k;
      body.lensMat.emissiveIntensity = lit;
      glow.scale.setScalar(0.02 + 0.26 * k * k);
      glow.material.opacity = Math.min(1, 0.15 + k);
      light.intensity = rules.phase === 'stunned' ? 0 : 0.15 + 2.6 * k * k;
      return out;
    },
    view: () => ({ active, phase: rules.phase, charge: rules.charge, pos: [...rules.pos], shots: rules.shots, returned: rules.returned, stings: rules.stings, bolts: bolts.live().length }),
    dispose() {
      scene.remove(root);
      drawn.dispose();
      body.owned.forEach((m) => m.dispose());
      body.geos.forEach((g) => g.dispose());
      glow.material.dispose();
      glowTex.dispose();
      light.dispose?.();
    },
  };
  return remote;
}
