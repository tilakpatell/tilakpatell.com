// The sweeps played (sweeps.js's rules): an ion storm front, a wall of
// streaked blue gas the size of a system's inner planets, sweeping across
// your path and draining the shields while you're in it; a comet passing
// close (the set pieces' own) and shedding a shower of ice as it goes by;
// and a black hole's tide, pulling you in (the scene's pulls take it, as
// they take the Maw's), with rocks and a ship dragged in past you. One
// player of the events' contract (sceneEvents.js), registering each while
// it runs: one of each kind at a time.
//
// createSweepsPlay(deps) → {
//   kinds: SWEEPS ('stormfront', 'cometpass', 'tidal'),
//   start(id, ship, ctx) → whether it started: the front from stormFront;
//     the comet on cometPass's pass (false with no room, or a comet already
//     going: the set pieces have the one); the tide by the nearest black hole
//     within its range of you (holeFor, over ctx.zones: the Maw's or lane
//     4a's), for as long as its row lasts, the debris and a ship dragged in
//     (dragLanes: rocks along a lane that ends in it, one of the side's
//     ordinary ships shrinking away at its end); forced with none near, a
//     note (EVENT.noHole) and false,
//   update(dt, t, live) → moving: the front on its way, its streaks
//     scrolling and flashing (held still with reduced motion), and inside it
//     the shields drained by lane 4a's stormDrain with the regen waiting
//     (state.hitAt, as after a hit, but no hit: no laser, no shake, no line
//     of a hit) and the HUD scrambled (state.static, but with reduced
//     motion), EVENT.storm and the crew's lines the first time you're in
//     it; let go once it's swept past you, or after the most its row lasts.
//     The comet sheds its ice COMETPASS.shed short of its closest (the
//     meteors' storm along iceLane, in ice, each shard a hit of
//     COMETPASS.damage, as rocks hit) and is let go once it's gone. The tide
//     shakes the ship by 0.3 of its k (but with reduced motion), and is let
//     go after its time or once you're out of its range,
//   pull(ship) → the tide's { v, k } (tidalPull), or null,
//   front() → the storm front running (stormFront's), or null,
//   running() → [{ id, kind, name, at, big, from }] (a front's at where its
//     middle is now; a comet's its closest point; a tide's the hole), count,
//     busy (each holds the director: its row's `holds`), drop(id), clear()
//     (the comet ended with it, if it's this one's), dispose(),
// }
// Its look, made when first wanted (and made ready then, `prepare`): the
// front, one box of an added-light basic material wearing streaks painted
// once (kit.js's paint), its offset scrolled: no shader. Hidden at rest.
// The comet is the set pieces' (setpieces.js), the ice and the debris the
// meteors' (meteors.js), the ship dragged in the traffic's (traffic.js).
//
// deps: values `group` (the map), `pieces` (the set pieces: the comet),
// `meteors`, `traffic` (null with reduced motion), `reduced`; and, read
// when wanted, `state()` (the scene's: shield, hitAt, clock, static,
// shake), `side()` (the scene's holder-aware side), `emit` (the crew's
// lines), `note(text)` (the HUD's), `prepare(o)` (the scene's warm),
// `solids()` (the frame's).

import * as THREE from 'three';
import { hot } from '../../../lib/three/canvasTexture';
import { EVENTS } from '../director';
import { paint, rng } from '../kit';
import { PALETTE } from '../palette';
import { SOLIDS } from '../ship';
import { stormDrain } from '../things/rules';
import { EVENT } from '../words';
import { COMETPASS, STORM, SWEEPS, TIDAL, cometPass, dragLanes, holeFor, iceLane, inStorm, stormAt, stormFront, stormPast, tidalPull } from './sweeps';

// the front's look: how bright its veil is, how fast its streaks run, how
// often it flashes (a second) and for how long, and how much its flash is
// lifted past the bloom's threshold; how hard the tide shakes the ship
export const FRONT = Object.freeze({ opacity: 0.3, scroll: 0.04, flashes: 0.6, flash: 0.14, glow: 2.4, tiles: Object.freeze([3, 9]) });
export const SHAKE = 0.3;
const STREAKS = 140; // (how many streaks a tile's painted with)

const posOf = (s) => [s.x, s.y ?? 0, s.z];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lasts = (kind) => EVENTS[kind].lasts;

export function createSweepsPlay(deps) {
  const { group, pieces = null, meteors = null, traffic = null, reduced = false } = deps;
  const { state, side: sideNow, emit = () => {}, note = () => {}, prepare = () => {}, solids = () => SOLIDS } = deps;

  const on = new Map(); // kind → { id, kind, name, at, big, from, age, … }
  let n = 0;

  // ── the front's look ──
  let wall = null;
  let streaks = null;
  const base = new THREE.Color(PALETTE.engine.hex);
  const flashed = hot(PALETTE.star.hex, FRONT.glow);
  const wallOf = () => {
    if (wall) return wall;
    // (long soft streaks along it, brighter and dimmer, painted once from a
    // seeded random: each a glow drawn out long and thin, and drawn again a
    // tile over where it runs off the edge, so the tiles meet unseen)
    streaks = paint(
      (g, w, h) => {
        const r = rng('ion storm front');
        g.fillStyle = 'rgba(255,255,255,0.06)';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < STREAKS; i++) {
          const [x, y, long, thin, a] = [r() * w, r() * h, w * (0.08 + r() * 0.3), 2 + r() * 7, 0.12 + r() * 0.5];
          for (const [dx, dy] of [[0, 0], [-w, 0], [w, 0], [0, -h], [0, h]]) {
            g.save();
            g.translate(x + dx, y + dy);
            g.scale(long, thin);
            const glow = g.createRadialGradient(0, 0, 0, 0, 0, 1);
            glow.addColorStop(0, `rgba(255,255,255,${a.toFixed(2)})`);
            glow.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = glow;
            g.fillRect(-1, -1, 2, 2);
            g.restore();
          }
        }
      },
      512,
      256,
    );
    streaks.wrapS = streaks.wrapT = THREE.RepeatWrapping;
    streaks.repeat.set(...FRONT.tiles); // (long along it, thin across: more of them across)
    const mat = new THREE.MeshBasicMaterial({ map: streaks, color: base.clone(), transparent: true, opacity: FRONT.opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    wall = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    wall.name = 'ion storm front';
    wall.visible = false;
    group.add(wall);
    prepare(wall);
    return wall;
  };
  const basis = new THREE.Matrix4();
  const showWall = (front) => {
    const m = wallOf();
    const [x, y, z] = [front.along, cross(front.n, front.along), front.n].map((v) => new THREE.Vector3(...v));
    m.quaternion.setFromRotationMatrix(basis.makeBasis(x, y, z));
    m.scale.set(front.width, front.width, front.depth);
    m.position.set(...front.at);
    m.material.color.copy(base); // (not left mid-flash by the last one)
    m.material.opacity = FRONT.opacity;
    m.visible = true;
  };

  const end = (kind) => {
    const s = on.get(kind);
    if (!s) return;
    on.delete(kind);
    if (kind === 'stormfront' && wall) wall.visible = false;
    if (kind === 'cometpass') s.comet?.end();
  };
  const register = (id, ship, at, more = {}) => {
    n += 1;
    on.set(id, { id: `${id}:${n}`, kind: id, name: EVENT.name[id], at, big: Boolean(EVENTS[id]?.big), from: posOf(ship), age: 0, ...more });
  };

  // ── each one's frame ──
  const stepStorm = (s, dt, t, live) => {
    s.age += dt;
    s.at = stormAt(s.front, s.age);
    wall.position.set(...s.at);
    // (its streaks running along it, and now and then a flash; held still for a visitor who asks for less motion)
    if (!reduced) {
      streaks.offset.x = (t * FRONT.scroll) % 1;
      if (s.flash > 0) s.flash -= dt;
      else if (Math.random() < FRONT.flashes * dt) s.flash = FRONT.flash;
      wall.material.color.copy(s.flash > 0 ? flashed : base);
      wall.material.opacity = s.flash > 0 ? FRONT.opacity * 2.5 : FRONT.opacity;
    }
    const p = live && posOf(live);
    if (p && inStorm(s.front, s.age, p)) {
      const st = state();
      const was = st.shield;
      st.shield = stormDrain(st.shield, dt);
      if (st.shield < was) st.hitAt = st.clock; // (the regen waits, as after a hit)
      if (!reduced) st.static = Math.max(st.static ?? 0, STORM.static);
      if (!s.said) {
        s.said = true;
        note(EVENT.storm);
        emit({ type: 'event', id: 'stormfront' });
      }
    }
    if ((p && stormPast(s.front, s.age, p)) || s.age > lasts('stormfront')[1]) end(s.kind);
  };
  const stepComet = (s, dt, t, live) => {
    s.age += dt;
    if (!s.comet.going) return end(s.kind);
    if (!s.shed && s.age >= s.pass.at - COMETPASS.shed) {
      s.shed = true;
      meteors?.storm(live ?? s.ship, s.rand, solids(), { lane: iceLane(s.pass), look: 'ice', damage: COMETPASS.damage, n: COMETPASS.shards });
    }
  };
  const stepTide = (s, dt, t, live) => {
    s.age += dt;
    const p = live && posOf(live);
    const g = p && tidalPull(s.hole, p);
    if (g && !reduced) {
      const st = state();
      st.shake = Math.max(st.shake ?? 0, SHAKE * g.k);
    }
    if (s.age >= s.lasts || (p && far(p, s.hole.at) > TIDAL.range * s.hole.reach)) end(s.kind);
  };
  const STEP = { stormfront: stepStorm, cometpass: stepComet, tidal: stepTide };

  // ── each one's start ──
  const startStorm = (ship, rand) => {
    const front = stormFront(ship, rand);
    showWall(front);
    register('stormfront', ship, front.at, { front, said: false, flash: 0 });
    return true;
  };
  const startComet = (ship, rand, round) => {
    if (!pieces || pieces.cometAt) return false; // (the set pieces have the one)
    const pass = cometPass(ship, rand, round);
    if (!pass) return false;
    const comet = pieces.comet(ship, { pass });
    register('cometpass', ship, pass.closest, { pass, comet, shed: false, ship, rand });
    emit({ type: 'event', id: 'cometpass' });
    return true;
  };
  const startTide = (ship, side, ctx, rand, round) => {
    const hole = holeFor(ctx?.zones ?? [], posOf(ship));
    if (!hole) {
      if (ctx?.force) note(EVENT.noHole);
      return false;
    }
    const [a, b] = lasts('tidal');
    register('tidal', ship, [...hole.at], { hole: { at: [...hole.at], reach: hole.reach }, lasts: a + rand() * (b - a) });
    const drag = dragLanes(hole, ship, rand, round);
    if (drag.debris) meteors?.storm(ship, rand, round, { lane: drag.debris, n: TIDAL.debris });
    if (drag.ship && side) traffic?.pulled(drag.ship, TIDAL.speed, side);
    note(EVENT.tidal);
    emit({ type: 'event', id: 'tidal' });
    return true;
  };

  return {
    kinds: [...SWEEPS],
    start(id, ship, ctx = null) {
      if (!SWEEPS.includes(id) || !ship || on.has(id)) return false;
      const rand = ctx?.rand ?? Math.random;
      const round = ctx?.solids ?? solids();
      if (id === 'stormfront') return startStorm(ship, rand);
      if (id === 'cometpass') return startComet(ship, rand, round);
      return startTide(ship, ctx?.side ?? sideNow?.() ?? null, ctx, rand, round);
    },
    update(dt, t, live) {
      if (!on.size) return false;
      for (const s of [...on.values()]) STEP[s.kind](s, dt, t, live);
      return on.size > 0;
    },
    pull(ship) {
      const s = on.get('tidal');
      return s && ship ? tidalPull(s.hole, posOf(ship)) : null;
    },
    front: () => on.get('stormfront')?.front ?? null,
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
      for (const kind of [...on.keys()]) end(kind);
    },
    dispose() {
      if (!wall) return;
      wall.removeFromParent();
      wall.geometry.dispose();
      wall.material.dispose();
      streaks.dispose();
    },
  };
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
