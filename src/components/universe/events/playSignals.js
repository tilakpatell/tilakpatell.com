// The signals played (signals.js's rules): a distress beacon blinking out
// ahead, and when you reach it a ship stranded there with pirates coming for
// it in two waves; a treasure signal, and when you reach it a cache to open
// (with a pirate pack by it now and then). One player of the events'
// contract (sceneEvents.js), registering each while it runs: one of each
// kind at a time.
//
// createSignalsPlay(deps) → {
//   kinds: SIGNALS ('stranded', 'treasure'),
//   start(id, ship, ctx) → whether it started: at `ctx.at` when the caller
//     says where (a beacon followed: the stranded ship's beacon there, or the
//     cache itself), else signals.js's signalSpot along the 3D nose, else,
//     forced, SIGNAL.near[0] straight ahead; false with no room, no side, one
//     of its kind already on, or (the stranded ship) no hunters or traffic,
//   update(dt, t, live) → moving (a beacon blinking), each signal's step:
//     reached, the stranded ship put there (one of traffic's, on a path of
//     three at HOLD: going nowhere) and the waves packed after it (hunters.js,
//     the side's pirates); saved, a deed ('rescued') and a note; lost, a
//     burst where it went and the crew's line for one lost (the escort's,
//     'escortLost'); the cache shown, its guards, and opened, paid,
//   running() → [{ id, kind, name, at, big, from }], count, busy (a stranded
//     ship holds the director: its row's `holds`), drop(id), clear(), dispose(),
// }
// Its looks, made when first wanted (and made ready then, `prepare`): a
// beacon for each kind (a sprite of a glow painted once, a fixed size on
// screen, its colour lifted past the bloom's threshold by hot(), blinking)
// and the cache (a small crate in the palette's grey). Each is hidden at rest.
//
// deps: values `group` (the map), `hunters` and `traffic` (null with
// reduced motion), `burn(at, size)` (a burst), `reduced` (no blink); and,
// read when wanted, `side()` (the scene's holder-aware side), `emit` (the
// crew's lines), `deed(what)`, `pay(what, n)`, `note(text)` (the HUD's),
// `prepare(o)` (the scene's warm), `solids()` (the frame's).

import * as THREE from 'three';
import { hot } from '../../../lib/three/canvasTexture';
import { EVENTS } from '../director';
import { paint, parts } from '../kit';
import { noseFrame } from '../lanes';
import { PALETTE } from '../palette';
import { SOLIDS } from '../ship';
import { pick as pickFaction } from '../sides';
import { EVENT } from '../words';
import { SIGNALS, STRANDED, createStranded, createTreasure, signalAhead, signalSpot } from './signals';

// a beacon on screen (sizeAttenuation off: a share of the view's height), how
// far past the bloom's threshold its colour is lifted, and how fast it blinks
export const BEACON = Object.freeze({ scale: 0.035, glow: 2.6, blink: 5 });
const COLOUR = Object.freeze({ stranded: PALETTE.shot.hex, treasure: PALETTE.sun.hex });
const HOLD = 0.01; // the stranded ship's speed along its path of three (it holds nearly still past SIGNAL.life)
const LOST = 1.4; // the burst where it went (the escort's)

export function createSignalsPlay(deps) {
  const { group, hunters = null, traffic = null, burn = () => {}, reduced = false } = deps;
  const { side: sideNow, emit = () => {}, deed = () => {}, pay = () => {}, note = () => {}, prepare = () => {}, solids = () => SOLIDS } = deps;

  const on = new Map(); // kind → { id, kind, name, at, big, from, side, rule, run }
  let n = 0;

  // ── the looks ──
  let glow = null;
  const beacons = {};
  let cache = null;
  const glowTex = () =>
    (glow ??= paint(
      (g, w, h) => {
        const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.2, 'rgba(255,255,255,0.85)');
        grad.addColorStop(0.5, 'rgba(255,255,255,0.25)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
      },
      64,
      64,
    ));
  const made = (o) => {
    o.visible = false;
    group.add(o);
    prepare(o);
    return o;
  };
  const beaconOf = (kind) => {
    if (beacons[kind]) return beacons[kind];
    const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: hot(COLOUR[kind], BEACON.glow), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false, toneMapped: false }));
    b.name = `${kind} beacon`;
    b.scale.setScalar(BEACON.scale);
    b.frustumCulled = false; // (a fixed size on screen: its bounds are no guide)
    return (beacons[kind] = made(b));
  };
  const cacheOf = () => {
    if (cache) return cache;
    const crate = parts([[new THREE.BoxGeometry(3, 1.9, 1.9)], [new THREE.BoxGeometry(3.2, 0.28, 2.06), [0, 0.55, 0]], [new THREE.BoxGeometry(3.2, 0.28, 2.06), [0, -0.55, 0]]]);
    cache = new THREE.Mesh(crate, new THREE.MeshStandardMaterial({ color: PALETTE.grey.hex, roughness: 0.7, metalness: 0.3 }));
    cache.name = 'cache';
    return made(cache);
  };
  const show = (o, at) => {
    o.position.set(at[0], at[1], at[2]);
    o.visible = true;
  };
  const hide = (o) => {
    if (o) o.visible = false;
  };

  // one let go, and its looks hidden
  const end = (kind) => {
    on.delete(kind);
    hide(beacons[kind]);
    if (kind === 'treasure') hide(cache);
  };

  // the stranded ship's frame: the pirates on it, the waves, how it ends
  const stepStranded = (s, dt, live, you) => {
    const prey = s.run?.ship ?? null;
    // (gone another way: shot down by you, or off the end of its path)
    if (s.rule.phase === 'defend' && !prey?.parent) return end(s.kind);
    let near = 0;
    if (prey && hunters) for (const h of hunters.wire()) if (Math.hypot(h[2] - prey.position.x, h[3] - prey.position.y, h[4] - prey.position.z) < STRANDED.near) near += 1;
    for (const e of s.rule.step(dt, { you, on: near, cleared: !hunters?.count })) {
      if (e.type === 'reached') {
        // (level beside where you've come in: a path of three, going nowhere)
        const r = live ? noseFrame(live).r : [1, 0, 0];
        s.run = traffic.escort([0, 1.5, 3].map((k) => s.at.map((v, i) => v + r[i] * k)), HOLD, s.side);
        if (!s.run) return end(s.kind);
      } else if (e.type === 'wave') {
        if (live) hunters.pack(pickFaction(s.side, 'pirates'), live, { prey: s.run.ship, size: STRANDED.pack, ace: false });
      } else if (e.type === 'saved') {
        deed('rescued');
        note(EVENT.saved);
        emit({ type: 'event', id: 'saved' });
        end(s.kind);
      } else if (e.type === 'lost') {
        const at = s.run.kill();
        if (at) burn(at, LOST);
        emit({ type: 'event', id: 'escortLost' });
        end(s.kind);
      } else if (e.type === 'gone') end(s.kind);
    }
  };
  // the treasure's: the cache shown, its guards, opened
  const stepTreasure = (s, dt, live, you) => {
    for (const e of s.rule.step(dt, { you })) {
      if (e.type === 'reached') {
        hide(beacons.treasure);
        show(cacheOf(), s.at);
      } else if (e.type === 'guards') {
        const who = pickFaction(s.side, 'pirates');
        if (who && live && hunters) hunters.pack(who, live, { size: STRANDED.pack, ace: false });
      } else if (e.type === 'opened') {
        pay('found', e.pay);
        note(EVENT.cache);
        end(s.kind);
      } else if (e.type === 'gone') end(s.kind);
    }
  };

  return {
    kinds: [...SIGNALS],
    start(id, ship, ctx = null) {
      if (!SIGNALS.includes(id) || !ship || on.has(id)) return false;
      const side = ctx?.side ?? sideNow();
      if (!side) return false;
      if (id === 'stranded' && (!hunters || !traffic || !pickFaction(side, 'pirates'))) return false;
      const round = ctx?.solids ?? solids();
      const rand = ctx?.rand ?? Math.random;
      const at = ctx?.at ?? signalSpot(ship, rand, round) ?? (ctx?.force ? signalAhead(ship, round) : null);
      if (!at) return false;
      n += 1;
      const rule = id === 'stranded' ? createStranded({ at }) : createTreasure({ at, rand });
      on.set(id, { id: `${id}:${n}`, kind: id, name: EVENT.name[id], at, big: Boolean(EVENTS[id]?.big), from: [ship.x, ship.y, ship.z], side, rule, run: null });
      // (a beacon followed to a cache: the cache itself there, the beacon being the one you followed)
      if (id === 'treasure' && ctx?.at) show(cacheOf(), at);
      else show(beaconOf(id), at);
      note(EVENT[id]);
      emit({ type: 'event', id });
      return true;
    },
    update(dt, t, live) {
      if (!on.size) return false;
      const you = live ? [live.x, live.y, live.z] : null;
      for (const s of [...on.values()]) (s.kind === 'stranded' ? stepStranded : stepTreasure)(s, dt, live, you);
      // (blinking, and the cache turning; held still for a visitor who asks for less motion)
      const k = reduced ? 1 : 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(t * BEACON.blink));
      for (const b of Object.values(beacons)) if (b.visible) b.scale.setScalar(BEACON.scale * k);
      if (cache?.visible && !reduced) cache.rotation.y = t * 0.4;
      return !reduced && on.size > 0;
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
      for (const kind of [...on.keys()]) end(kind);
    },
    dispose() {
      glow?.dispose();
      for (const b of Object.values(beacons)) b.material.dispose();
      cache?.geometry.dispose();
      cache?.material.dispose();
    },
  };
}
