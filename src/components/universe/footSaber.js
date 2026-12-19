// A lightsaber on a world's ground (./footScene.js): the blade drawn as the duel draws it, the guard that turns
// the troops' bolts, and the cuts that chain and step in. The rules are pure and tested; the bridge draws them.
//
// The guard (the right button or R held, a blade in hand) stands before the body as one of the bolt step's blades
// (lib/combat/bolt.js), so a bolt from in front meets it first and is turned. Met within GUARD.parry of raising
// it, a parry: the bolt flies at the chest of whoever fired it, for nothing. Later, a block: it glances off within
// GUARD.spread of the way it came, for GUARD.block of the guard's focus; spent, the guard breaks till it has
// rested. A cut lowers it for GUARD.recover. Each press inside COMBO.window of the last is the chain's next link
// (three, the last the hardest and widest), and steps in toward the nearest trooper in front (at most LUNGE.most,
// to stand LUNGE.meet off it), the cut reaching as far as the step carries; one the Force has off its feet (Luke's
// push) draws the lunge from further and takes the cut harder.
//
// The blade is lib/three/saberBlade.js's, unchanged. It draws in metres, and its halo and ribbon are written in
// the world's own coordinates, so on the map (METRE to a metre) it stands in a frame of its own at the hero's feet,
// a metre to a unit, and those two parts are carried out of it each frame. Its two lights are taken out: a light
// added changes the scene's count, and every lit material would compile again. The old blade is hidden, and put back.
//
//   GUARD, COMBO, LUNGE                    the numbers (s, m, rad)
//   createGuard(), holdGuard(g, down, now), guarding(g, now), meetBolt(g, now) → { perfect, cost, broken },
//     tickGuard(g, dt, now)                the guard, pure
//   guardBlade(me, R, metre) → { id, base, tip, r, side, test }   the guard as the bolt step's blade
//   homeDir(from, to), glance(dir, up, k), turnBolt(bolt, at, { perfect, home, up, k })   a bolt turned
//   createCombo(), nextLink(c, now) → 0…2; cutOf(w, link, step, metre) → the weapon for a cut
//   lungeOf(me, troops, { range, R, metre }) → { to, step, thrown } | null; createCarry(), startCarry(c, to, step),
//     carryStep(c, dt) → map units this frame
//   bladeColour(hex) → a saberBlade COLORS key
//   createFootSaber({ root, fx, level, reduced, target, canvas, metre, rng, kick, emit }) → { draw(dt, clock, party, R, lead),
//     tick(dt, now, { armed, held? }), blades(me, R), turned(e, shooter, R, me, now) → { perfect }, cut(me, w, troops, R, now)
//     → { link, mult, w, to }, landed(hits, me, R), carry(me, dt, R, clear) → me, info(), clear(), dispose() }

import * as T from 'three';
import { BLADE, COLORS, HILT_STYLES, createSaberBlade } from '../../lib/three/saberBlade';
import { segCapsule } from '../../lib/combat/bolt';
import { createFelt } from '../../lib/feel/felt';
import { CARRY } from '../../lib/arms/carry';
import { FOOT, METRE, TROOPS, apart, at, bearing, facingAlong, offset, vec } from './foot';

// parry (s after raising it), block (focus a block costs), regen (focus a second, after `rest` s), recover (s a cut
// keeps it down), spread (rad a block glances), back (hits a turned bolt is worth: a stormtrooper has 2), ahead and
// wide (m it stands before the body and wider than it), arc (rad either side of the way you face it covers), chest
// (of a shooter's height, where a parry sends it), rise (1/s it comes up), tilt and lift (rad the blade is laid over)
export const GUARD = Object.freeze({ parry: 0.22, block: 0.18, regen: 0.45, rest: 0.5, recover: 0.3, spread: 0.32, back: 2, ahead: 0.3, wide: 0.3, arc: 1.75, chest: 0.62, rise: 12, tilt: 0.9, lift: 0.35 });
// window (s a press chains), mult and arc (each link's damage and width), force (a cut at one off its feet)
export const COMBO = Object.freeze({ window: 0.85, mult: Object.freeze([1, 1.2, 1.7]), arc: Object.freeze([1, 1.1, 1.4]), force: 1.5 });
// most (m a step carries), meet (m it stops short), arc (rad ahead it looks), force (m further for one in the air), time (s)
export const LUNGE = Object.freeze({ most: 2.8, meet: 1.4, arc: 0.7, force: 1.5, time: 0.14 });

const EPS = 1e-9;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ── The guard ──
export const createGuard = () => ({ up: false, at: -Infinity, focus: 1, spentAt: -Infinity, cutAt: -Infinity });

export function holdGuard(g, down, now) {
  if (down && !g.up) g.at = now;
  g.up = Boolean(down);
  return g;
}

export const guarding = (g, now) => g.up && g.focus > 0 && now - g.cutAt >= GUARD.recover - EPS;

export function meetBolt(g, now) {
  const perfect = now - g.at <= GUARD.parry + EPS;
  const cost = perfect ? 0 : GUARD.block;
  if (cost) [g.focus, g.spentAt] = [Math.max(0, g.focus - cost), now];
  return { perfect, cost, broken: g.focus <= 0 };
}

export function tickGuard(g, dt, now) {
  if (now - g.spentAt >= GUARD.rest - EPS) g.focus = Math.min(1, g.focus + GUARD.regen * dt);
}

// the guard as the bolt step sees it: the body's capsule (foot.js's footBodies) stood GUARD.ahead before it and
// GUARD.wide wider, met only by a bolt coming from within GUARD.arc of the way you face
export function guardBlade(me, R, metre = METRE) {
  const g = at(me, R);
  const front = vec.scale(me.f, GUARD.ahead * metre);
  const base = vec.add(vec.add(g, me.n, 0.3 * metre), front, 1);
  const tip = vec.add(vec.add(g, me.n, 1.75 * metre), front, 1);
  const r = FOOT.hit * 0.75 * (metre / METRE) + GUARD.wide * metre;
  const facing = Math.cos(GUARD.arc);
  return {
    id: 'me',
    base,
    tip,
    r,
    side: 'you',
    test: (a, e) => {
      const k = segCapsule(a, e, base, tip, r);
      if (!k) return null;
      const d = vec.unit(vec.add(e, a, -1));
      return -vec.dot(d, me.f) >= facing ? k : null;
    },
  };
}

// ── A bolt turned ──
export const homeDir = (from, to) => vec.unit(vec.add(to, from, -1));

// dir turned about `up` by k (−1…1) of GUARD.spread
export function glance(dir, up, k) {
  if (!k) return [...dir];
  const a = k * GUARD.spread;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const u = vec.unit(up);
  const kv = vec.cross(u, dir);
  const d = vec.dot(u, dir) * (1 - c);
  return vec.unit([dir[0] * c + kv[0] * s + u[0] * d, dir[1] * c + kv[1] * s + u[1] * d, dir[2] * c + kv[2] * s + u[2] * d]);
}

// (the bolt step has already turned it back along its line, the blade's now: this aims it)
export function turnBolt(bolt, where, { perfect, home = null, up = [0, 1, 0], k = 0 }) {
  bolt.dir = perfect ? (home ? homeDir(where, home) : [...bolt.dir]) : glance(bolt.dir, up, k);
  bolt.pos = [...where];
  bolt.damage = GUARD.back;
  return bolt;
}

// ── The cuts ──
export const createCombo = () => ({ link: -1, at: -Infinity });

export function nextLink(c, now) {
  c.link = c.link >= 0 && now - c.at <= COMBO.window ? (c.link + 1) % COMBO.mult.length : 0;
  c.at = now;
  return c.link;
}

export const cutOf = (w, link, step, metre = METRE) => ({ ...w, range: w.range + step / metre, arc: w.arc * COMBO.arc[link] });

export function lungeOf(me, troops, { range, R, metre = METRE }) {
  let best = null;
  for (const t of troops ?? []) {
    if (t.alive === false) continue;
    const thrown = (t.h ?? 0) > 0;
    const d = apart(me, t, R);
    if (d > (range + LUNGE.most + (thrown ? LUNGE.force : 0)) * metre) continue;
    if (d > EPS && Math.abs(bearing(me.n, me.f, vec.add(t.n, me.n, -1))) > LUNGE.arc) continue;
    if (!best || d < best.d) best = { to: t, d, thrown };
  }
  return best && { to: best.to, step: clamp(best.d - LUNGE.meet * metre, 0, LUNGE.most * metre), thrown: best.thrown };
}

export const createCarry = () => ({ to: null, total: 0, gone: 0, t: LUNGE.time });

export const startCarry = (c, to, step) => Object.assign(c, { to, total: step, gone: 0, t: 0 });

// eased: fast out of the step, slowing into the cut
export function carryStep(c, dt) {
  if (!(c.total > 0) || c.t >= LUNGE.time) return 0;
  c.t += dt;
  if (c.t >= LUNGE.time - EPS) c.t = LUNGE.time;
  const want = c.total * (1 - Math.pow(1 - c.t / LUNGE.time, 3));
  const d = want - c.gone;
  c.gone = want;
  return d;
}

// ── The colour ──
const linear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
export function bladeColour(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? '');
  if (!m) return 'azure';
  const n = parseInt(m[1], 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => linear(c / 255));
  let best = 'azure';
  let bd = Infinity;
  for (const [key, c] of Object.entries(COLORS)) {
    const d = (c[0] - rgb[0]) ** 2 + (c[1] - rgb[1]) ** 2 + (c[2] - rgb[2]) ** 2;
    if (d < bd) [best, bd] = [key, d];
  }
  return best;
}

// ── The bridge ──
const V = T.Vector3;
const UP = new V(0, 1, 0);
const BACK = HILT_STYLES.single.gripOffset + BLADE.emitterOrigin; // m from where pose() is given to the blade's mouth
const PARRY_SPARK = '#fff2d6';
const BLOCK_SPARK = '#ffb070';
const HIT_SPARK = '#ffd9a0'; // (molten armour)

export function createFootSaber({ root, fx = null, level = 'high', reduced = false, target = typeof window !== 'undefined' ? window : null, canvas = null, metre = METRE, rng = Math.random, kick = null, emit = () => {} } = {}) {
  const guard = createGuard();
  const combo = createCombo();
  const carrying = createCarry();
  const felt = createFelt({ reduced, kick });
  const held = { mouse: false, key: false };
  let armed = false;
  let now = 0;
  let lead = 0;
  const e3 = new V();
  const d3 = new V();
  const n3 = new V();
  const inv = new T.Matrix4();

  // the guard's hand: the right button or R held (R's press stays the scene's own, a vent, which a blade has none of)
  const off = new AbortController();
  const on = (el, type, fn) => el?.addEventListener?.(type, fn, { signal: off.signal });
  const typing = (e) => e.target?.closest?.('input,textarea,select,[contenteditable]');
  on(target, 'mousedown', (e) => e.button === 2 && armed && (held.mouse = true));
  on(target, 'mouseup', (e) => e.button === 2 && (held.mouse = false));
  on(target, 'keydown', (e) => e.code === 'KeyR' && !typing(e) && !e.metaKey && !e.ctrlKey && !e.altKey && (held.key = true));
  on(target, 'keyup', (e) => e.code === 'KeyR' && (held.key = false));
  on(target, 'blur', () => (held.mouse = held.key = false));
  on(canvas, 'contextmenu', (e) => armed && e.preventDefault());

  // (made at the start and kept hidden, so the map's warm-up compiles them before the first is seen)
  const make = (i) => {
    const space = new T.Group();
    space.name = 'foot-saber';
    space.visible = false;
    root.add(space);
    const blade = createSaberBlade(space, { level, seed: 31 + i * 17, style: 'single' });
    blade.hilt.visible = false; // (the hilt in the hand is gunplay.js's)
    blade.lights.forEach((l) => l.removeFromParent());
    // (out, to light as it is first seen)
    blade.retract();
    blade.update(1, 0);
    // its halo and ribbon, which draw in the world's coordinates: carried out of the frame each frame
    const glows = [];
    const trails = [];
    for (const o of space.children) {
      const u = o.material?.uniforms;
      if (u?.uA && u.uB && u.uR) {
        const g = { a: u.uA.value, b: u.uB.value, wa: new V(), wb: new V(), r: u.uR.value, u };
        u.uA.value = g.wa;
        u.uB.value = g.wb;
        glows.push(g);
      } else if (u?.uSpeed) trails.push(o.geometry);
    }
    return { space, blade, glows, trails, gun: null, legacy: null, baseZ: null, k: 0 };
  };
  const drawn = root ? [make(0), make(1)] : []; // the lead's and the mate's

  const toWorld = (e) => {
    const m = e.space.matrixWorld;
    const s = m.getMaxScaleOnAxis();
    for (const g of e.glows) {
      g.wa.copy(g.a).applyMatrix4(m);
      g.wb.copy(g.b).applyMatrix4(m);
      g.u.uR.value = g.r * s;
    }
    for (const geo of e.trails) {
      const pos = geo.attributes.position;
      const rows = geo.drawRange.count > 0 && Number.isFinite(geo.drawRange.count) ? geo.drawRange.count / 6 + 1 : 0;
      for (let v = 0; v < Math.min(rows * 2, pos.count); v++) e3.fromBufferAttribute(pos, v).applyMatrix4(m).toArray(pos.array, v * 3);
      pos.needsUpdate = true;
    }
  };

  const letGo = (e) => {
    if (e.legacy) e.legacy.visible = true;
    if (e.gun && e.baseZ != null) e.gun.rotation.z = e.baseZ;
    e.legacy = e.gun = null;
    e.baseZ = null;
  };

  // (hidden, and put out at once: it lights again as it is next seen)
  const hide = (e, clock) => {
    if (!e.space.visible) return;
    e.blade.retract();
    e.blade.update(1, clock);
    e.space.visible = false;
  };
  // (put away: hidden, the old blade back)
  const drop = (e, clock = now) => {
    letGo(e);
    hide(e, clock);
  };

  const leadBlade = () => drawn[lead]?.blade ?? null;

  return {
    guard,
    // the party's blades where their hands are (after the figures are posed); `lead`: the one you play
    draw(dt, clock, party, R, leadIndex = 0) {
      lead = leadIndex;
      drawn.forEach((e, i) => {
        const p = party?.[i];
        const gun = p?.gp?.spec?.blade && p.gp.gun?.parent !== null ? p.gp.gun : null;
        const old = gun?.getObjectByName('blade') ?? null;
        if (!old || !p.w) return drop(e, clock);
        if (e.gun !== gun) {
          letGo(e);
          e.gun = gun;
          e.legacy = old;
          e.baseZ = gun.rotation.z;
          // (its colour: the one its holder carries, lib/arms/carry.js's)
          const c = COLORS[bladeColour(CARRY[p.spec?.id]?.colour)];
          e.blade.color.setRGB(c[0], c[1], c[2]);
        }
        old.visible = false;
        if (p.group?.visible === false) return hide(e, clock);
        if (!e.space.visible) e.blade.ignite();
        e.space.visible = true;
        // the frame: at the feet, up out of the ground, a metre to a unit
        e.space.position.fromArray(at(p.w, R));
        e.space.quaternion.setFromUnitVectors(UP, n3.fromArray(p.w.n));
        e.space.scale.setScalar(metre);
        e.space.updateMatrixWorld(true);
        // the guard: the blade laid over in front of you (the swing's turn of the gun is the scene's, set each frame)
        const want = i === lead && guarding(guard, now) ? 1 : 0;
        e.k += (want - e.k) * (1 - Math.exp(-GUARD.rise * dt));
        if (e.k > 1e-4 || want) {
          gun.rotation.z = e.baseZ - e.k * GUARD.tilt;
          gun.rotation.x -= e.k * GUARD.lift;
        } else gun.rotation.z = e.baseZ;
        // the old blade's mouth and way, in the frame: the new one's mouth there
        old.updateWorldMatrix(true, false);
        old.getWorldPosition(e3);
        d3.copy(UP).transformDirection(old.matrixWorld);
        inv.copy(e.space.matrixWorld).invert();
        e3.applyMatrix4(inv);
        d3.transformDirection(inv);
        e.blade.pose(e3.addScaledVector(d3, -BACK), d3);
        e.blade.update(dt, clock);
        toWorld(e);
      });
    },
    // each frame: whether you hold a blade out on the ground (`armed`), and the guard's hand (held: the input's, else given)
    tick(dt, t, { armed: a = false, held: h = null } = {}) {
      armed = Boolean(a);
      now = t;
      holdGuard(guard, armed && (h ?? (held.mouse || held.key)), now);
      tickGuard(guard, dt, now);
    },
    // the bolt step's blades: the guard, while it is up
    blades: (me, R) => (me && guarding(guard, now) ? [guardBlade(me, R, metre)] : []),
    // a bolt the guard turned (the bolt step's 'deflect'): aimed, its sparks, the blade's flare, the feel and the sound
    turned(e, shooter, R, me, at0 = now) {
      const r = meetBolt(guard, at0);
      const home = shooter && shooter.alive !== false ? vec.add(at(shooter, R), shooter.n, (TROOPS[shooter.kind]?.tall ?? 1.8 * metre) * GUARD.chest) : null;
      turnBolt(e.bolt, e.at, { perfect: r.perfect, home, up: me?.n ?? [0, 1, 0], k: rng() * 2 - 1 });
      fx?.sparks(new V(...e.at), new V(...e.bolt.dir), r.perfect ? PARRY_SPARK : BLOCK_SPARK, r.perfect ? 24 : 12);
      leadBlade()?.clash(r.perfect ? 1.25 : 0.7);
      felt(r.perfect ? 'perfectParry' : 'parry', r.perfect ? 1 : 0.5);
      emit({ type: 'impact', near: 1 });
      emit({ type: 'foot', id: 'deflect', perfect: r.perfect });
      return r;
    },
    // a cut of yours: its link, its weight, how far it reaches, and the step in begun
    cut(me, w, troops, R, at0 = now) {
      const link = nextLink(combo, at0);
      guard.cutAt = at0;
      const l = me ? lungeOf(me, troops, { range: w.range, R, metre }) : null;
      if (l) startCarry(carrying, l.to, l.step);
      return { link, mult: COMBO.mult[link] * (l?.thrown ? COMBO.force : 1), w: cutOf(w, link, l?.step ?? 0, metre), to: l?.to ?? null };
    },
    // the troopers a cut of yours struck: sparks off their armour, the blade flared
    landed(hits, me, R) {
      if (!hits?.length || !me) return;
      const from = vec.add(at(me, R), me.n, 1.2 * metre);
      for (const t of hits) {
        const c = vec.add(at(t, R), t.n, (TROOPS[t.kind]?.tall ?? 1.8 * metre) * 0.58);
        fx?.sparks(new V(...c), new V(...vec.unit(vec.add(from, c, -1))), HIT_SPARK, 16);
      }
      leadBlade()?.clash(0.6);
    },
    // you, carried along the step in this frame (stopped by what `clear(to)` says is in the way)
    carry(me, dt, R, clear = () => true) {
      const d = carryStep(carrying, dt);
      if (!(d > 0) || !me) return me;
      const to = carrying.to;
      const b = to ? bearing(me.n, me.f, vec.add(to.n, me.n, -1)) : 0;
      const o = offset(me, d * Math.cos(b), -d * Math.sin(b), R);
      const next = { ...me, n: o.n, f: to ? facingAlong(o.n, vec.add(to.n, o.n, -1)) : o.f };
      if (!clear(next)) {
        carrying.total = 0;
        return me;
      }
      return next;
    },
    info: () => ({
      blades: drawn.filter((e) => e.space.visible).length,
      seg: drawn.map((e) => ({ a: e.glows[0]?.wa.toArray() ?? null, b: e.glows[0]?.wb.toArray() ?? null, on: e.blade.on })),
      guard: { up: guarding(guard, now), focus: guard.focus },
      link: combo.link,
    }),
    // the walk over: the blades gone, the old ones back, the guard down
    clear() {
      drawn.forEach((e) => drop(e));
      Object.assign(guard, createGuard());
      Object.assign(combo, createCombo());
      Object.assign(carrying, createCarry());
      held.mouse = held.key = false;
      armed = false;
    },
    dispose() {
      this.clear();
      for (const e of drawn) {
        e.blade.dispose();
        e.space.removeFromParent();
      }
      drawn.length = 0;
      off.abort();
    },
  };
}
