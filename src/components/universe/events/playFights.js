// The fights played (fights.js's rules): a jump pulled up short by pirates,
// the law after a runner, and a derelict that wakes and turns its guns on
// you. One player of the events' contract (sceneEvents.js), registering
// each while it runs: one of each kind at a time. The pirates and the police
// are the hunters' (hunters.js), the runner one of traffic's (traffic.js's
// escort); of its own it draws only a derelict's lights (and a hulk, where
// it stands one in), and its bolts are the scene's power bolts.
//
// createFightsPlay(deps) → {
//   kinds: ['waylay', 'smuggler', 'derelict'],
//   spool(j, ship, ctx): a jump spooling up (the scene's events tell every
//     player once a jump): marked for a waylay when a check asked for the
//     next one (markJump: past the roll, the arrival's minute and the
//     director, but never one canWaylay leaves out), or when the roll hits
//     (waylayChance, by the system's hazard, the heat and the shields),
//     canWaylay allows it and the director would bring one now
//     (ctx.director.allows); either way a check's mark is used up,
//   markJump() → true (false with no hunters: reduced motion): the next jump
//     to spool is a check's to waylay,
//   outOfJump(j, park) → park: a marked jump's park pulled up short of it
//     (waylayPark, 1,500 to 6,000 short, in the destination's own sector,
//     clear of its bodies read from its rows, `places.sector(key)`, and of the
//     frame's solids), and the waylay armed; packs nothing (the jump's own
//     clears come after); the park as given for any other jump, a marked one
//     whose sector isn't at hand, or no room,
//   afterJump(j, park, ctx) → event: with the waylay armed for this jump,
//     no dock opens (lane 3's state.arrived goes), the side's pirates drop in
//     ahead and hold the drive down (interdict), the HUD says so, the director
//     counts it as its last (ctx.director.noted), 'waylay' is registered (big)
//     and the trip's cut short: { type: 'arrived', id, done: false }; else
//     { type: 'jumped', id }, a jump's own,
//   start(id, ship, ctx) → whether it started: 'waylay' with a jump going
//     marks it (the director's pick, or forced) if canWaylay allows it; with
//     none, forced only: the jump's flash where you are and the pirates in
//     ahead, as a waylaid jump's; 'smuggler', a runner of the side's (its
//     civil kind, outlawed, on smugglerLane at SMUGGLER.speed times its
//     speed) and the side's police after it; false with no hunters, traffic
//     or police, no room, or one already on; 'derelict', the wreck at
//     `ctx.at` when the caller says (a trap sprung: the derelict zone there,
//     else one of the least size there), else the nearest derelict zone
//     within NEED_NEAR.derelict of you past its hull (lane 2's lattice
//     derelict or legacy one, its own hull; lane 4a's battle debris, a hulk
//     stood in at its middle), else a hulk stood in out ahead
//     (derelictStandIn); its lights on, its guns waking (createDerelictGun);
//     false with no hunters (reduced motion), no side, no room, or one
//     already on,
//   update(dt, t, live) → moving (false: nothing of its own to draw): the
//     waylay let go once its pirates have gone (or after the most it lasts,
//     half again); the chase ended at smugglerEnd (the runner shot down, past
//     SMUGGLER.away or off the end of its lane, or the police gone); the
//     derelict's guns (moving: its lights blink): awake, its pirates sent
//     out from its hull (hunters.pack with `from`) and a bolt every
//     DERELICT.fire at you within its range, led onto where you'll be, that
//     hurts (DERELICT.damage) if it lands within WRECK.hurts of you,
//   targets: the derelict while it's up ([] else), hit(from, to, punch) → a
//     shot of yours into it ({ id, kind, at (a Vector3, where it struck),
//     size, down }) or null: down at DERELICT.hp, a burst and a pirate's deed
//     ('killPirate'), and it's let go,
//   running(), count, busy (all three hold the director), drop(id), clear()
//     (lets go of every one, its looks hidden, and keeps a jump's mark and the
//     armed waylay: the jump's way out clears between outOfJump and
//     afterJump), dispose(),
// }
// deps: values `hunters` and `traffic` (null with reduced motion), `places`
// (lane 3's: sector(key)), `rand` (the draws; the roll is ctx.rand); and,
// read when wanted, `state()` (ship, jump, then, arrived, heat, shield),
// `side()` (the scene's holder-aware side), `emit` (the crew's lines),
// `note(text)` (the HUD's), `flash(park)` (the jump's flash at a point:
// crashFx's arrival), `spaceT()` (the shared clock), `solids()` (the frame's);
// for the derelict, values `group` (the map), `burn(at, size)` (a burst),
// `reduced` (no blink), and, read when wanted, `bolts()` (the scene's power
// bolts: galaxy/shared/fx.js's createBolts), `hurt(n)` (off your shields),
// `deed(what)`, `prepare(o)` (the scene's warm).

import * as THREE from 'three';
import { parseSpaceId } from '../../../lib/space/address.js';
import { hot } from '../../../lib/three/canvasTexture';
import { EVENTS } from '../director';
import { paint } from '../kit';
import { PALETTE } from '../palette';
import { SOLIDS } from '../ship';
import { pick as pickFaction } from '../sides';
import { TYPES } from '../traffic';
import { EVENT } from '../words';
import { DERELICT, SMUGGLER, bodiesOf, canWaylay, createDerelictGun, derelictStandIn, smugglerEnd, smugglerLane, waylayChance, waylayPark } from './fights';
import { NEED_NEAR } from './zones';
import { device } from '../../../lib/device';
import { builtParts } from '../things/built';

export const FIGHTS = Object.freeze(['waylay', 'smuggler', 'derelict']);
export const HULK_LONG = 1.6; // (a stood-in hulk's length, in its wreck's sizes: what the shape it replaced had)
// a derelict's looks and bolts: its lights (how far off its middle in its
// sizes, their share of the view's height, how far past the bloom's
// threshold, how fast they blink), its bolts (their colour, width and
// length), how near you one must land to hurt, the sphere your shots strike
// (in its sizes: the hull's half-length), the burst it goes up in (its
// sizes), and a legacy wonder's hull, of the zone's reach (lane 2's middle
// layer draws one that size: expanse/scene/nearThings.js's WONDER_NEAR)
export const WRECK = Object.freeze({ off: 0.5, scale: 0.022, glow: 2.6, blink: 3, bolt: Object.freeze([6, 1.4, 0.4]), width: 0.5, length: 12, hurts: 1.2, body: 0.8, burst: 0.6, wonder: 0.12 });
const LIGHTS = [
  [1, 1, 1],
  [-1, -1, 1],
  [-1, 1, -1],
  [1, -1, -1],
].map((d) => d.map((c) => c / Math.sqrt(3))); // (round its middle, every way it could be turned)
const NONE = Object.freeze([]);
const HULL_OUT = 0.5; // (its pirates come out of it this far off its middle toward you, in its sizes)
const PIRATES = [3, 4]; // (a waylay's pack)
const LONGEST = 1.5; // (an event held past this many times the most its row lasts is let go)

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const between = (rand, [a, b]) => a + Math.floor(rand() * (b - a + 1));

export function createFightsPlay(deps) {
  const { hunters = null, traffic = null, places = null, rand = Math.random, group = null, burn = () => {}, reduced = false } = deps;
  const { state, side: sideNow = () => null, emit = () => {}, note = () => {}, flash = () => {}, spaceT = () => 0, solids = () => SOLIDS } = deps;
  const { bolts = () => null, hurt = () => {}, deed = () => {}, prepare = () => {} } = deps;

  const on = new Map(); // kind → { id, kind, name, at, big, from, age, … }
  let n = 0;
  let forceNext = false; // (a check's mark: the next jump to spool)
  let marked = null; // (the jump marked, till it comes out)
  let waylaid = null; // { id }: the waylay armed, between outOfJump and afterJump

  const register = (kind, ship, at, more = {}) => {
    n += 1;
    on.set(kind, { id: `${kind}:${n}`, kind, name: EVENT.name[kind], at, big: Boolean(EVENTS[kind]?.big), from: [ship.x, ship.y ?? 0, ship.z], age: 0, ...more });
    emit({ type: 'event', id: kind });
  };
  const end = (kind) => {
    if (kind === 'derelict') hideWreck();
    on.delete(kind);
  };
  const mark = (j) => {
    if (!canWaylay(j, { then: state().then, arriving: false })) return false;
    marked = j;
    return true;
  };

  // the pirates in ahead of you, holding the drive down (a waylaid jump's, or one forced)
  const ambush = (ship, side) => {
    const who = pickFaction(side, 'pirates');
    if (!who || !hunters || !ship) return false;
    hunters.pack(who, ship, { ahead: true, interdict: true, size: between(rand, PIRATES), ace: false });
    note(EVENT.waylaid);
    register('waylay', ship, [ship.x, ship.y ?? 0, ship.z], { faction: who });
    return true;
  };

  // the runner: where it is, whether it's down or away
  const runnerNow = (s) => {
    const m = s.run.ship;
    if (!m.parent) return s.run.arrived ? 'away' : 'down';
    return far([m.position.x, m.position.y, m.position.z], s.start) > SMUGGLER.away ? 'away' : 'alive';
  };
  const startSmuggler = (ship, side, ctx) => {
    const kind = side.distress?.civil;
    const police = side.police?.faction;
    if (!hunters || !traffic || !kind || !police) return false;
    const r = ctx?.rand ?? rand;
    const pts = smugglerLane(ship, r, ctx?.solids ?? solids());
    if (!pts) return false;
    const run = traffic.escort(pts, SMUGGLER.speed * (TYPES[kind]?.speed ?? 5), side, { outlaw: true });
    if (!run) return false;
    hunters.pack(police, ship, { prey: run.ship, size: between(r, SMUGGLER.police), ace: false });
    register('smuggler', ship, pts[1], { run, start: [...pts[0]], police });
    note(EVENT.smuggler);
    return true;
  };

  // ── a derelict ──
  let lights = null;
  let hulk = null;
  const toVec = new THREE.Vector3();
  const fromVec = new THREE.Vector3();
  const made = (o) => {
    o.visible = false;
    group?.add(o);
    prepare(o);
    return o;
  };
  const lightsOf = () => {
    if (lights) return lights;
    const glow = paint(
      (g, w, h) => {
        const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.25, 'rgba(255,255,255,0.8)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
      },
      32,
      32,
    );
    const mat = new THREE.SpriteMaterial({ map: glow, color: hot(PALETTE.shot.hex, WRECK.glow), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false, toneMapped: false });
    lights = LIGHTS.map(() => {
      const l = new THREE.Sprite(mat);
      l.name = 'derelict light';
      l.scale.setScalar(WRECK.scale);
      l.frustumCulled = false; // (a fixed size on screen: its bounds are no guide)
      return made(l);
    });
    return lights;
  };
  // a hulk stood in, as lane 2 draws a derelict: the wreck field's frigate, snapped in two, built from the hull's
  // kit (../things/built.js), a group of part meshes, the same on every level; 1.6 of the wreck's size long
  const hulkOf = () => {
    if (hulk) return hulk;
    hulk = new THREE.Group();
    hulk.name = 'derelict hulk';
    const body = new THREE.Group();
    const box = new THREE.Box3();
    for (const p of builtParts('derelict', { level: deps.level ?? device().detail ?? 'mid' }) ?? []) {
      const m = new THREE.Mesh(p.geometry, p.material);
      m.name = p.name;
      p.geometry.computeBoundingBox();
      box.union(p.geometry.boundingBox);
      body.add(m);
    }
    if (!box.isEmpty()) {
      const span = box.getSize(new THREE.Vector3());
      body.scale.setScalar(HULK_LONG / Math.max(span.x, span.y, span.z));
      body.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-body.scale.x);
    }
    hulk.add(body);
    return made(hulk);
  };
  const hideWreck = () => {
    for (const l of lights ?? []) l.visible = false;
    if (hulk) hulk.visible = false;
  };
  // the wreck that wakes: { at, size, own } (own: a hulk of ours stood in), or null
  const wreckFor = (ship, ctx) => {
    const zones = (ctx?.zones ?? []).filter((z) => z.what === 'derelict');
    const sizeOf = (z) => (z.src === 'wonder' ? z.reach * WRECK.wonder : z.reach);
    const ownOf = (z) => z.src === 'extra'; // (battle debris: plates and girders, no hull of its own)
    const wreck = (z) => ({ at: [...z.at], size: ownOf(z) ? DERELICT.size[0] : sizeOf(z), own: ownOf(z) });
    if (ctx?.at) {
      const z = zones.filter((q) => far(q.at, ctx.at) <= q.reach).sort((a, b) => far(a.at, ctx.at) - far(b.at, ctx.at))[0];
      return z ? wreck(z) : { at: [...ctx.at], size: DERELICT.size[0], own: false };
    }
    const p = [ship.x, ship.y ?? 0, ship.z];
    let best = null;
    for (const z of zones) {
      const gap = far(z.at, p) - z.reach;
      if (gap <= NEED_NEAR.derelict && (!best || gap < best.gap)) best = { z, gap };
    }
    if (best) return wreck(best.z);
    const h = derelictStandIn(ship, ctx?.rand ?? rand, ctx?.solids ?? solids());
    return h ? { ...h, own: true } : null;
  };
  const startDerelict = (ship, side, ctx) => {
    if (!hunters) return false; // (reduced motion: no events, as ever)
    const w = wreckFor(ship, ctx);
    if (!w) return false;
    const gun = createDerelictGun({ at: w.at, size: w.size, rand: ctx?.rand ?? rand });
    const target = { id: null, at: { x: w.at[0], y: w.at[1], z: w.at[2] }, vel: { x: 0, y: 0, z: 0 }, size: w.size, kind: 'derelict', hp: gun.hp, hpMax: DERELICT.hp, threat: 0 };
    register('derelict', ship, [...w.at], { gun, size: w.size, own: w.own, side, target, prev: null, vel: [0, 0, 0] });
    target.id = on.get('derelict').id;
    lightsOf().forEach((l, i) => {
      l.position.set(...w.at.map((c, k) => c + LIGHTS[i][k] * WRECK.off * w.size));
      l.visible = true;
    });
    if (w.own) {
      const h = hulkOf();
      h.position.set(...w.at);
      h.rotation.set(0, (ctx?.rand ?? rand)() * Math.PI * 2, 0.2);
      h.scale.setScalar(w.size);
      h.visible = true;
    }
    note(EVENT.derelict);
    return true;
  };
  // its guns and its lights, this frame
  const wreckOn = (s, dt, t, live) => {
    const k = reduced ? 1 : 0.65 + 0.35 * Math.sin(t * WRECK.blink * Math.PI * 2);
    for (const l of lights ?? []) l.scale.setScalar(WRECK.scale * k);
    const you = live ? [live.x, live.y ?? 0, live.z] : null;
    if (you && s.prev && dt > 0) for (let a = 0; a < 3; a++) s.vel[a] = (you[a] - s.prev[a]) / dt; // (how you're going: what its guns lead)
    s.prev = you;
    const was = s.gun.phase;
    const shots = s.gun.step(dt, you ? { at: you, vel: s.vel } : null);
    if (was === 'waking' && s.gun.phase === 'awake') {
      s.target.threat = 1;
      const who = pickFaction(s.side, 'pirates');
      const toward = you ?? s.at;
      const d = far(toward, s.at) || 1;
      const out = s.at.map((c, a) => c + ((toward[a] - c) / d) * HULL_OUT * s.size);
      if (who && hunters && live) hunters.pack(who, live, { from: { x: out[0], y: out[1], z: out[2] }, size: DERELICT.drones, ace: false });
    }
    const b = shots.length ? bolts() : null;
    for (const shot of shots) {
      b?.fire(fromVec.set(...shot.from), toVec.set(...shot.to), {
        color: WRECK.bolt,
        speed: DERELICT.speed,
        width: WRECK.width,
        length: WRECK.length,
        onHit: (p) => {
          const st = state();
          const me = st.ship;
          if (me && !st.crash && Math.hypot(p.x - me.x, p.y - (me.y ?? 0), p.z - me.z) < WRECK.hurts) hurt(DERELICT.damage);
        },
      });
    }
  };
  // a shot of yours into the derelict: where it strikes its sphere, or null
  const strikes = (s, from, to) => {
    const c = s.at;
    const R = WRECK.body * s.size;
    const d = [to.x - from.x, to.y - from.y, to.z - from.z];
    const m = [from.x - c[0], from.y - c[1], from.z - c[2]];
    const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
    const bq = m[0] * d[0] + m[1] * d[1] + m[2] * d[2];
    const cq = m[0] * m[0] + m[1] * m[1] + m[2] * m[2] - R * R;
    if (cq <= 0) return new THREE.Vector3(from.x, from.y, from.z); // (from inside it)
    if (a < 1e-12 || bq > 0) return null;
    const disc = bq * bq - a * cq;
    if (disc < 0) return null;
    const u = (-bq - Math.sqrt(disc)) / a;
    return u <= 1 ? new THREE.Vector3(from.x + d[0] * u, from.y + d[1] * u, from.z + d[2] * u) : null;
  };

  return {
    kinds: [...FIGHTS],
    spool(j, ship, ctx) {
      const forced = forceNext;
      forceNext = false;
      if (!hunters || !j || marked === j) return;
      if (forced) {
        mark(j);
        return;
      }
      const st = state();
      const arriving = Boolean(ctx?.director?.arriving);
      const chance = waylayChance({ hazard: ctx?.here?.system?.hazard ?? null, heat: st.heat ?? 0, arriving, calm: (st.shield ?? 100) < 50 });
      if ((ctx?.rand ?? rand)() >= chance) return;
      if (canWaylay(j, { then: st.then, arriving }) && ctx?.director?.allows?.('waylay')) marked = j;
    },
    markJump() {
      if (!hunters) return false;
      forceNext = true;
      return true;
    },
    outOfJump(j, park) {
      if (!j || marked !== j) return park;
      marked = null;
      const key = parseSpaceId(j.id)?.key ?? null;
      const sector = key && places?.sector?.(key);
      const ship = state().ship;
      if (!sector || !ship || !park) return park;
      const bodies = [...bodiesOf(sector, spaceT(), [park.x, park.y ?? 0, park.z]), ...solids()];
      const p = waylayPark([ship.x, ship.y ?? 0, ship.z], park, rand, { bodies, key });
      if (!p) return park;
      waylaid = { id: j.id };
      return p;
    },
    afterJump(j, park, ctx) {
      if (!j || waylaid?.id !== j.id) return { type: 'jumped', id: j?.id ?? null };
      waylaid = null;
      const st = state();
      st.arrived = null; // (cut short: no dock opens, lane 3's)
      ambush(st.ship, ctx?.side ?? sideNow());
      ctx?.director?.noted?.('waylay');
      return { type: 'arrived', id: j.id, done: false };
    },
    start(id, ship, ctx = null) {
      if (!FIGHTS.includes(id) || !ship || on.has(id)) return false;
      const side = ctx?.side ?? sideNow();
      if (!side) return false;
      if (id === 'smuggler') return startSmuggler(ship, side, ctx);
      if (id === 'derelict') return startDerelict(ship, side, ctx);
      // (a waylay: a jump going is marked; with none, forced, the pirates where you are)
      const j = state().jump;
      if (j) return Boolean(hunters) && mark(j);
      if (!ctx?.force || !hunters || !pickFaction(side, 'pirates')) return false;
      flash({ x: ship.x, y: ship.y ?? 0, z: ship.z, heading: ship.heading ?? 0 });
      return ambush(ship, side);
    },
    update(dt, t, live) {
      if (!on.size) return false;
      let moving = false;
      for (const s of [...on.values()]) {
        s.age += dt;
        if (s.age > LONGEST * EVENTS[s.kind].lasts[1]) end(s.kind);
        else if (s.kind === 'waylay' && !hunters?.strength(s.faction)) end(s.kind);
        else if (s.kind === 'smuggler' && smugglerEnd({ runner: runnerNow(s), police: hunters?.strength(s.police) ?? 0 })) end(s.kind);
        else if (s.kind === 'derelict') {
          wreckOn(s, dt, t, live);
          moving = true;
        }
      }
      return moving;
    },
    get targets() {
      const s = on.get('derelict');
      if (!s) return NONE;
      s.target.hp = s.gun.hp;
      return [s.target];
    },
    hit(from, to, punch = 1) {
      const s = on.get('derelict');
      const at = s && strikes(s, from, to);
      if (!at) return null;
      const down = s.gun.hit(punch);
      if (down) {
        burn(new THREE.Vector3(...s.at), WRECK.burst * s.size);
        deed('killPirate');
        end('derelict');
      }
      return { id: s.id, kind: 'derelict', at, size: s.size, down };
    },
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
      on.clear();
      hideWreck();
    },
    dispose() {
      on.clear();
      hideWreck();
      if (lights) {
        lights[0].material.map?.dispose();
        lights[0].material.dispose();
        for (const l of lights) l.removeFromParent();
      }
      if (hulk) {
        hulk.traverse((o) => {
          o.geometry?.dispose();
          o.material?.dispose();
        });
        hulk.removeFromParent();
      }
    },
  };
}
